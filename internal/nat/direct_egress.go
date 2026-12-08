package nat

import (
	"context"
	"encoding/json"
	"fmt"
	"net/netip"
	"os/exec"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/alexnikon/cascade/internal/db"
)

// DirectEgressConfig describes the direct path of a client interface.
type DirectEgressConfig struct {
	ID, Address, IPv4 string
	Strict            bool
}

type DirectEgressStatus struct {
	State string `json:"state"`
	Error string `json:"error,omitempty"`
	WAN   string `json:"wan,omitempty"`
}

type directRuntime struct {
	config      DirectEgressConfig
	status      DirectEgressStatus
	guard       string
	initialized bool
}

type directCommand func(input, command string, args ...string) (string, error)

type directManager struct {
	mu       sync.Mutex
	entries  map[string]directRuntime
	run      directCommand
	gateways func() ([]string, error)
}

var direct = directManager{entries: make(map[string]directRuntime), run: runDirectCommand, gateways: directGatewayDevices}

func runDirectCommand(input, command string, args ...string) (string, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, command, args...)
	cmd.Stdin = strings.NewReader(input)
	out, err := cmd.CombinedOutput()
	if err != nil {
		return "", fmt.Errorf("%s: %w: %s", command, err, strings.TrimSpace(string(out)))
	}
	return string(out), nil
}

type directRoute struct {
	Device string `json:"dev"`
	Source string `json:"prefsrc"`
}

func (m *directManager) routes(family string, args ...string) ([]directRoute, error) {
	out, err := m.run("", "ip", append([]string{"-j", family, "route"}, args...)...)
	if err != nil {
		return nil, err
	}
	var routes []directRoute
	return routes, json.Unmarshal([]byte(out), &routes)
}

func (m *directManager) wan() (directRoute, []string, error) {
	main, err := m.routes("-4", "show", "table", "main", "default")
	if err != nil {
		return directRoute{}, nil, err
	}
	if len(main) == 0 || main[0].Device == "" {
		return directRoute{}, nil, fmt.Errorf("no IPv4 default WAN")
	}
	chosen, err := m.routes("-4", "get", "1.1.1.1")
	if err != nil || len(chosen) == 0 || chosen[0].Device != main[0].Device || chosen[0].Source == "" {
		return directRoute{}, nil, fmt.Errorf("cannot determine the primary WAN IPv4")
	}
	v6, err := m.routes("-6", "show", "table", "main", "default")
	if err != nil {
		return directRoute{}, nil, err
	}
	var devices []string
	for _, route := range append(main, v6...) {
		if route.Device != "" && !slices.Contains(devices, route.Device) {
			devices = append(devices, route.Device)
		}
	}
	return chosen[0], devices, nil
}

func (m *directManager) addressOnWAN(dev, ip string) error {
	out, err := m.run("", "ip", "-j", "-4", "address", "show", "dev", dev)
	if err != nil {
		return err
	}
	var interfaces []struct {
		Addresses []struct {
			Local string `json:"local"`
		} `json:"addr_info"`
	}
	if err := json.Unmarshal([]byte(out), &interfaces); err != nil {
		return err
	}
	for _, iface := range interfaces {
		for _, addr := range iface.Addresses {
			if addr.Local == ip {
				return nil
			}
		}
	}
	return fmt.Errorf("Direct Egress IPv4 %s is missing from %s", ip, dev)
}

func ValidateDirectEgress(c DirectEgressConfig, checkWAN bool) error {
	if c.IPv4 == "" {
		if c.Strict {
			return fmt.Errorf("Strict Egress requires a Direct Egress IPv4")
		}
		return nil
	}
	ip, err := netip.ParseAddr(c.IPv4)
	if err != nil || !ip.Is4() || !ip.IsGlobalUnicast() {
		return fmt.Errorf("Direct Egress IPv4 must be a unicast IPv4 address")
	}
	prefix, err := netip.ParsePrefix(c.Address)
	if err != nil || !prefix.Addr().Is4() {
		return fmt.Errorf("Direct Egress IPv4 requires an IPv4 client subnet")
	}
	if checkWAN {
		wan, _, err := direct.wan()
		if err != nil {
			return err
		}
		if wan.Source == c.IPv4 {
			return fmt.Errorf("Direct Egress IPv4 must differ from the primary WAN IPv4")
		}
		return direct.addressOnWAN(wan.Device, c.IPv4)
	}
	return nil
}

// SetDirectEgress reconciles rules before an enabled interface can forward.
// An SNAT failure is recoverable with the strict guard in place.
func SetDirectEgress(c DirectEgressConfig, enabled bool) error {
	direct.mu.Lock()
	defer direct.mu.Unlock()
	if !enabled || c.IPv4 == "" {
		if _, exists := direct.entries[c.ID]; !exists && c.IPv4 != "" {
			direct.entries[c.ID] = directRuntime{}
		}
		return direct.remove(c.ID)
	}
	return direct.reconcile(c)
}

func DirectEgressState(id string) DirectEgressStatus {
	direct.mu.Lock()
	defer direct.mu.Unlock()
	if entry, ok := direct.entries[id]; ok {
		return entry.status
	}
	return DirectEgressStatus{State: "inactive"}
}

// WatchDirectEgress retries failures and detects runtime address changes.
func WatchDirectEgress(ctx context.Context) {
	ticker := time.NewTicker(2 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			direct.mu.Lock()
			for _, entry := range direct.entries {
				if entry.config.IPv4 == "" {
					_ = direct.remove(entry.config.ID)
					continue
				}
				_ = direct.reconcile(entry.config)
			}
			direct.mu.Unlock()
		}
	}
}

func directTable(id string) string { return "cascade_egress_" + id }

func (m *directManager) replaceGuard(id, rules string) error {
	table := directTable(id)
	// Add is idempotent. Deleting and recreating in the same transaction
	// replaces an existing guard without exposing an unguarded packet.
	batch := fmt.Sprintf("add table inet %s\ndelete table inet %s\n", table, table)
	_, err := m.run(batch+rules, "nft", "-f", "-")
	return err
}

func directGatewayDevices() ([]string, error) {
	rows, err := db.DB().Query(`SELECT DISTINCT g.interface FROM gateways g
 JOIN interfaces i ON i.id=g.interface
 WHERE g.enabled=1 ORDER BY g.interface`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var devices []string
	for rows.Next() {
		var device string
		if err := rows.Scan(&device); err != nil {
			return nil, err
		}
		devices = append(devices, device)
	}
	return devices, rows.Err()
}

func directGuard(c DirectEgressConfig, subnet string, devices, gateways []string, usable bool) string {
	table := directTable(c.ID)
	var names []string
	for _, dev := range devices {
		names = append(names, fmt.Sprintf("%q", dev))
	}
	wan := "{ " + strings.Join(names, ", ") + " }"
	rules := fmt.Sprintf(`table inet %s {
 chain forward {
  type filter hook forward priority -5; policy accept;
  iifname %q oifname %s meta nfproto ipv6 counter drop
`, table, c.ID, wan)
	for _, gw := range gateways {
		rules += fmt.Sprintf("  iifname %q oifname %q meta nfproto ipv6 return\n", c.ID, gw)
	}
	rules += fmt.Sprintf(`  iifname %q meta nfproto ipv6 counter drop
  iifname %q oifname %s ip saddr != %s counter drop
 }
 chain post {
  type filter hook postrouting priority 101; policy accept;
`, c.ID, c.ID, wan, subnet)
	match := fmt.Sprintf("  oifname %s ct direction original ct original ip saddr %s", wan, subnet)
	if usable {
		rules += match + " ip saddr " + c.IPv4 + " fib saddr type local counter return\n"
	}
	return rules + match + " counter drop\n }\n}\n"
}

func (m *directManager) reconcile(c DirectEgressConfig) error {
	entry := m.entries[c.ID]
	entry.config = c
	entry.status = DirectEgressStatus{State: "error", WAN: entry.status.WAN}
	report := func(err error) {
		entry.status.Error = err.Error()
		m.entries[c.ID] = entry
	}

	if err := ValidateDirectEgress(c, false); err != nil {
		report(err)
		return err
	}
	wan, devices, err := m.wan()
	if err != nil {
		report(err)
		return err
	}
	entry.status.WAN = wan.Device
	prefix, _ := netip.ParsePrefix(c.Address) // Validated above.
	subnet := prefix.Masked().String()
	addressErr := m.addressOnWAN(wan.Device, c.IPv4)
	if wan.Source == c.IPv4 {
		addressErr = fmt.Errorf("Direct Egress IPv4 is now the primary WAN IPv4")
	}
	if c.Strict {
		var gatewayDevices []string
		if m.gateways != nil {
			gatewayDevices, err = m.gateways()
			if err != nil {
				report(err)
				return err
			}
		}
		guard := directGuard(c, subnet, devices, gatewayDevices, addressErr == nil)
		if guard != entry.guard {
			if err := m.replaceGuard(c.ID, guard); err != nil {
				report(err)
				return err
			}
			entry.guard = guard
		}
	}
	var desired []string
	if addressErr == nil {
		desired = []string{"-s", subnet, "-o", wan.Device, "-m", "mark", "--mark", "0x0",
			"-m", "set", "--match-set", "ru_ips", "dst", "-m", "comment", "--comment",
			directTable(c.ID), "-j", "SNAT", "--to-source", c.IPv4}
	}
	if err := m.syncSNAT(c.ID, desired); err != nil {
		report(err)
		if c.Strict {
			return nil
		}
		return err
	}
	if !c.Strict && (!entry.initialized || entry.guard != "") {
		if err := m.replaceGuard(c.ID, ""); err != nil {
			report(err)
			return err
		}
		entry.guard = ""
	}
	entry.initialized = true
	if addressErr != nil {
		report(addressErr)
		return nil
	}
	entry.status.State = "applied"
	m.entries[c.ID] = entry
	return nil
}

func (m *directManager) syncSNAT(id string, desired []string) error {
	iptables := func(args ...string) (string, error) {
		return m.run("", "iptables-nft", append([]string{"-w", "2", "-t", "nat"}, args...)...)
	}
	out, err := iptables("-S", "POSTROUTING")
	if err != nil {
		return err
	}
	var stale [][]string
	found := false
	for _, line := range strings.Split(out, "\n") {
		fields := strings.Fields(line)
		if len(fields) < 3 || fields[0] != "-A" || fields[1] != "POSTROUTING" {
			continue
		}
		args := fields[2:]
		comment := slices.Index(args, "--comment")
		if comment < 0 || comment+1 >= len(args) || strings.Trim(args[comment+1], `"`) != directTable(id) {
			continue
		}
		args[comment+1] = directTable(id)
		if !found && slices.Equal(args, desired) {
			found = true
		} else {
			stale = append(stale, args)
		}
	}
	if !found && len(desired) > 0 {
		if _, err := iptables(append([]string{"-I", "POSTROUTING", "1"}, desired...)...); err != nil {
			return err
		}
	}
	for _, args := range stale {
		if _, err := iptables(append([]string{"-D", "POSTROUTING"}, args...)...); err != nil {
			return err
		}
	}
	return nil
}

func (m *directManager) remove(id string) error {
	entry, exists := m.entries[id]
	if !exists {
		return nil
	}
	entry.config = DirectEgressConfig{ID: id}
	err := m.syncSNAT(id, nil)
	if err == nil {
		err = m.replaceGuard(id, "")
	}
	if err != nil {
		entry.status = DirectEgressStatus{State: "error", Error: err.Error()}
		m.entries[id] = entry
		return err
	}
	delete(m.entries, id)
	return nil
}
