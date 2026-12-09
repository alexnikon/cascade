package nat

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net"
	"net/netip"
	"os"
	"os/exec"
	"slices"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/alexnikon/cascade/internal/db"
)

// DirectEgressConfig describes the direct path of a client interface.
type DirectEgressConfig struct {
	ID, Address, IPv4 string
	Strict            bool
}

type DirectEgressStatus struct {
	State           string `json:"state"`
	Error           string `json:"error,omitempty"`
	WAN             string `json:"wan,omitempty"`
	AddressPresent  bool   `json:"-"`
	AddressKnown    bool   `json:"-"`
	SNATApplied     bool   `json:"-"`
	GuardActive     bool   `json:"-"`
	DroppedPackets  uint64 `json:"-"`
	ReconcileErrors uint64 `json:"-"`
}

type directRuntime struct {
	config         DirectEgressConfig
	status         DirectEgressStatus
	guard          string
	initialized    bool
	touched        bool
	stopped        bool
	topology       string
	retry          directRetry
	lastDropRaw    uint64
	lastDropRead   time.Time
	dropReadFailed bool
}

type directCommand func(input, command string, args ...string) (string, error)

type directManager struct {
	mu       sync.Mutex
	locks    sync.Map
	entries  map[string]directRuntime
	run      directCommand
	gateways func() ([]string, error)
}

var direct = directManager{entries: make(map[string]directRuntime), run: runDirectCommand, gateways: directGatewayDevices}

type directCommandError struct {
	command string
	cause   error
	output  string
}

func (e *directCommandError) Error() string {
	if e.output == "" {
		return fmt.Sprintf("%s: %v", e.command, e.cause)
	}
	return fmt.Sprintf("%s: %v: %s", e.command, e.cause, e.output)
}
func (e *directCommandError) Unwrap() error { return e.cause }

func runDirectCommand(input, command string, args ...string) (string, error) {
	return runDirectCommandTimeout(5*time.Second, input, command, args...)
}

func runDirectCommandTimeout(timeout time.Duration, input, command string, args ...string) (string, error) {
	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()
	cmd := exec.CommandContext(ctx, command, args...)
	cmd.WaitDelay = time.Second
	cmd.Stdin = strings.NewReader(input)
	out, err := cmd.CombinedOutput()
	if err != nil {
		if errors.Is(ctx.Err(), context.DeadlineExceeded) {
			err = ctx.Err()
		}
		return "", &directCommandError{command: command, cause: err, output: strings.TrimSpace(string(out))}
	}
	return string(out), nil
}

func retryableDirectError(err error) bool {
	if errors.Is(err, context.DeadlineExceeded) || errors.Is(err, syscall.EAGAIN) ||
		errors.Is(err, syscall.EBUSY) || errors.Is(err, syscall.ENOBUFS) ||
		errors.Is(err, syscall.EINTR) {
		return true
	}
	var exit *exec.ExitError
	if errors.As(err, &exit) {
		if status, ok := exit.Sys().(syscall.WaitStatus); ok && status.Signaled() {
			// A crash is not a retryable exit code.
			return false
		}
	}
	var command *directCommandError
	if !errors.As(err, &command) {
		return false
	}
	out := strings.ToLower(command.output)
	for _, message := range []string{"resource temporarily unavailable", "resource busy", "xtables lock", "set ru_ips doesn't exist", "no buffer space available"} {
		if strings.Contains(out, message) {
			return true
		}
	}
	return false
}

type directRetry struct {
	key       string
	delay     time.Duration
	next      time.Time
	permanent bool
	lastLog   time.Time
}

func (r directRetry) ready(now time.Time, key string, force bool) bool {
	return force || key != r.key || (!r.permanent && !now.Before(r.next))
}

func (r *directRetry) fail(id, key string, now time.Time, err error) {
	if key != r.key {
		*r = directRetry{key: key, lastLog: r.lastLog}
	}
	r.permanent = !retryableDirectError(err)
	if !r.permanent {
		r.delay = min(max(5*time.Second, 2*r.delay), 2*time.Minute)
		r.next = now.Add(r.delay)
	}
	if r.lastLog.IsZero() || now.Sub(r.lastLog) >= time.Minute {
		log.Printf("nat: Direct Egress %s: %v", id, err)
		r.lastLog = now
	}
}

func (m *directManager) entry(id string) (directRuntime, bool) {
	m.mu.Lock()
	defer m.mu.Unlock()
	entry, ok := m.entries[id]
	return entry, ok
}

func (m *directManager) store(id string, entry directRuntime) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.entries[id] = entry
}

func (m *directManager) forget(id string) {
	m.mu.Lock()
	defer m.mu.Unlock()
	delete(m.entries, id)
}

func (m *directManager) interfaceLock(id string) *sync.Mutex {
	lock, _ := m.locks.LoadOrStore(id, &sync.Mutex{})
	return lock.(*sync.Mutex)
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
	return direct.set(c, enabled)
}

func (m *directManager) set(c DirectEgressConfig, enabled bool) error {
	lock := m.interfaceLock(c.ID)
	lock.Lock()
	defer lock.Unlock()
	if !enabled || c.IPv4 == "" {
		if _, exists := m.entry(c.ID); !exists && c.IPv4 != "" {
			m.store(c.ID, directRuntime{})
		}
		return m.remove(c.ID)
	}
	previous, existed := m.entry(c.ID)
	err := m.reconcile(c)
	if err != nil && (!existed || previous.stopped) {
		entry, _ := m.entry(c.ID)
		if !entry.touched {
			// A read-only preflight failed before any mutation was attempted.
			entry.stopped = true
			m.store(c.ID, entry)
		}
	}
	return err
}

// RecordDirectEgressRejection exposes a failed, rolled-back initial PATCH
// without scheduling any cleanup for objects already confirmed absent.
func RecordDirectEgressRejection(id string, err error) {
	lock := direct.interfaceLock(id)
	lock.Lock()
	defer lock.Unlock()
	if _, exists := direct.entry(id); !exists {
		direct.store(id, directRuntime{stopped: true,
			status: DirectEgressStatus{State: "error", Error: err.Error(), ReconcileErrors: 1}})
	}
}

func DirectEgressState(id string) DirectEgressStatus {
	if entry, ok := direct.entry(id); ok {
		return entry.status
	}
	return DirectEgressStatus{State: "inactive"}
}

// sampleDrops reads kernel counters in the background, never during a scrape.
// A failed read is delayed so a broken nft binary cannot create a tight loop.
func (m *directManager) sampleDrops(id string, now time.Time) {
	entry, ok := m.entry(id)
	interval := 30 * time.Second
	if entry.dropReadFailed {
		interval = 2 * time.Minute
	}
	if !ok || !entry.status.GuardActive || now.Sub(entry.lastDropRead) < interval {
		return
	}
	entry.lastDropRead = now
	m.store(id, entry)
	out, err := m.run("", "nft", "-j", "list", "table", "inet", directTable(id))
	if err != nil {
		entry.dropReadFailed = true
		m.store(id, entry)
		return
	}
	var listing struct {
		NFTables []struct {
			Rule *struct {
				Expr []map[string]json.RawMessage `json:"expr"`
			} `json:"rule"`
		} `json:"nftables"`
	}
	if json.Unmarshal([]byte(out), &listing) != nil {
		entry.dropReadFailed = true
		m.store(id, entry)
		return
	}
	var raw uint64
	for _, object := range listing.NFTables {
		if object.Rule == nil {
			continue
		}
		var drops bool
		var packets uint64
		for _, expr := range object.Rule.Expr {
			if _, ok := expr["drop"]; ok {
				drops = true
			}
			if counter, ok := expr["counter"]; ok {
				var value struct {
					Packets uint64 `json:"packets"`
				}
				if json.Unmarshal(counter, &value) == nil {
					packets += value.Packets
				}
			}
		}
		if drops {
			raw += packets
		}
	}
	entry, ok = m.entry(id)
	if !ok || !entry.status.GuardActive {
		return
	}
	if raw >= entry.lastDropRaw {
		entry.status.DroppedPackets += raw - entry.lastDropRaw
	} else {
		entry.status.DroppedPackets += raw
	}
	entry.lastDropRaw = raw
	entry.dropReadFailed = false
	m.store(id, entry)
}

// WatchDirectEgress observes topology changes and reconciles each interface
// independently. A slow or failing command cannot queue work for its peers.
func WatchDirectEgress(ctx context.Context) {
	direct.watch(ctx)
}

func (m *directManager) watch(ctx context.Context) {
	ticker := time.NewTicker(2 * time.Second)
	defer ticker.Stop()
	var running sync.WaitGroup
	defer running.Wait()
	for {
		select {
		case <-ctx.Done():
			return
		case now := <-ticker.C:
			m.mu.Lock()
			var ids []string
			for id, entry := range m.entries {
				if !entry.stopped {
					ids = append(ids, id)
				}
			}
			m.mu.Unlock()
			if len(ids) == 0 {
				continue
			}
			topology := directTopology()
			for _, id := range ids {
				lock := m.interfaceLock(id)
				if !lock.TryLock() {
					continue
				}
				running.Add(1)
				go func() {
					defer running.Done()
					defer lock.Unlock()
					m.poll(id, now, topology)
					m.sampleDrops(id, now)
				}()
			}
		}
	}
}

// directTopology reads stable indicators without starting a helper process.
// Packet counters in the proc route files do not contribute to the key.
func directTopology() string {
	var parts []string
	interfaces, _ := net.Interfaces()
	for _, iface := range interfaces {
		addrs, _ := iface.Addrs()
		for _, addr := range addrs {
			parts = append(parts, fmt.Sprint(iface.Name, iface.Flags, addr))
		}
		parts = append(parts, fmt.Sprint(iface.Name, iface.Flags))
	}
	if raw, err := os.ReadFile("/proc/net/route"); err == nil {
		for _, line := range strings.Split(string(raw), "\n") {
			cols := strings.Fields(line)
			if len(cols) >= 8 && cols[1] == "00000000" {
				parts = append(parts, strings.Join([]string{cols[0], cols[2], cols[3], cols[6], cols[7]}, " "))
			}
		}
	}
	if raw, err := os.ReadFile("/proc/net/ipv6_route"); err == nil {
		for _, line := range strings.Split(string(raw), "\n") {
			cols := strings.Fields(line)
			if len(cols) >= 10 && cols[1] == "00" {
				parts = append(parts, strings.Join([]string{cols[4], cols[5], cols[8], cols[9]}, " "))
			}
		}
	}
	slices.Sort(parts)
	return strings.Join(parts, "\n")
}

func (m *directManager) poll(id string, now time.Time, topology string) {
	entry, ok := m.entry(id)
	if !ok || entry.stopped {
		return
	}
	changed := topology != entry.topology
	if !changed && !entry.retry.ready(now, entry.retry.key, false) {
		return
	}
	entry.topology = topology
	if changed {
		entry.retry = directRetry{lastLog: entry.retry.lastLog}
	}
	m.store(id, entry)
	if entry.config.IPv4 == "" {
		_ = m.removeAt(id, now)
		return
	}
	_ = m.reconcileAt(entry.config, now, false)
}

func directTable(id string) string { return "cascade_egress_" + id }

func (m *directManager) replaceGuard(id, rules string) (attempted bool, err error) {
	table := directTable(id)
	// Inspect only table names. Never manufacture a table just to remove it.
	out, err := m.run("", "nft", "list", "tables")
	if err != nil {
		return false, err
	}
	present := slices.Contains(strings.Split(out, "\n"), "table inet "+table)
	if !present && rules == "" {
		return false, nil
	}
	if present {
		// Delete and recreate in the same transaction; the old guard survives
		// rejected batches and no intermediate unguarded state is exposed.
		rules = fmt.Sprintf("delete table inet %s\n", table) + rules
	}
	_, err = m.run(rules, "nft", "-f", "-")
	return true, err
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
	return m.reconcileAt(c, time.Now(), true)
}

func (m *directManager) reconcileAt(c DirectEgressConfig, now time.Time, force bool) error {
	entry, _ := m.entry(c.ID)
	entry.config, entry.stopped = c, false
	entry.status.AddressKnown, entry.status.AddressPresent = false, false
	if force {
		entry.topology = directTopology()
		entry.retry = directRetry{lastLog: entry.retry.lastLog}
	}
	report := func(key string, err error) {
		entry.retry.fail(c.ID, key, now, err)
		entry.status.State, entry.status.Error = "error", err.Error()
		entry.status.ReconcileErrors++
		entry.status.SNATApplied = false
		m.store(c.ID, entry)
	}
	observeFailure := func(err error) error {
		if entry.retry.ready(now, "unavailable", force) {
			report("unavailable", err)
		}
		return err
	}
	if err := ValidateDirectEgress(c, false); err != nil {
		return observeFailure(err)
	}
	wan, devices, err := m.wan()
	if err != nil {
		return observeFailure(err)
	}
	entry.status.WAN = wan.Device
	prefix, _ := netip.ParsePrefix(c.Address) // Validated above.
	subnet := prefix.Masked().String()
	addressErr := m.addressOnWAN(wan.Device, c.IPv4)
	if wan.Source == c.IPv4 {
		addressErr = fmt.Errorf("Direct Egress IPv4 is now the primary WAN IPv4")
	}
	entry.status.AddressPresent = addressErr == nil
	entry.status.AddressKnown = true
	var guard string
	if c.Strict {
		var gateways []string
		if m.gateways != nil {
			gateways, err = m.gateways()
			if err != nil {
				return observeFailure(err)
			}
		}
		guard = directGuard(c, subnet, devices, gateways, addressErr == nil)
	}
	key := fmt.Sprint(c, wan, devices, guard, addressErr)
	if !entry.retry.ready(now, key, force) {
		m.store(c.ID, entry)
		return nil
	}
	if c.Strict && (guard != entry.guard || !entry.initialized) {
		attempted, err := m.replaceGuard(c.ID, guard)
		entry.touched = entry.touched || attempted
		if err != nil {
			// The process may have died after the kernel committed the transaction.
			// Invalidate the cache so a rollback reads the actual kernel state.
			entry.guard, entry.initialized = "", false
			entry.status.GuardActive = false
			report(key, err)
			return err
		}
		entry.guard, entry.initialized = guard, true
		entry.status.GuardActive = true
		entry.lastDropRaw = 0
	}
	var desired []string
	if addressErr == nil {
		desired = []string{"-s", subnet, "-o", wan.Device, "-m", "mark", "--mark", "0x0",
			"-m", "set", "--match-set", "ru_ips", "dst", "-m", "comment", "--comment",
			directTable(c.ID), "-j", "SNAT", "--to-source", c.IPv4}
	}
	// A failed insertion or removal can have changed the kernel before exit.
	entry.touched = true
	if err := m.syncSNAT(c.ID, desired); err != nil {
		report(key, err)
		if c.Strict {
			return nil
		} // Guard is already active.
		return err
	}
	entry.status.SNATApplied = len(desired) > 0
	if !c.Strict && (!entry.initialized || entry.guard != "") {
		if _, err := m.replaceGuard(c.ID, ""); err != nil {
			entry.guard, entry.initialized = "", false
			report(key, err)
			return err
		}
		entry.guard = ""
		entry.status.GuardActive = false
	}
	entry.initialized = true
	if addressErr != nil {
		report(key, addressErr)
		return nil
	}
	entry.retry = directRetry{lastLog: entry.retry.lastLog}
	entry.status.State, entry.status.Error = "applied", ""
	m.store(c.ID, entry)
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
	entry, ok := m.entry(id)
	if !ok {
		return nil
	}
	entry.retry = directRetry{lastLog: entry.retry.lastLog}
	entry.topology = directTopology()
	m.store(id, entry)
	return m.removeAt(id, time.Now())
}

func (m *directManager) removeAt(id string, now time.Time) error {
	entry, exists := m.entry(id)
	if !exists {
		return nil
	}
	if entry.stopped {
		m.forget(id)
		return nil
	}
	entry.config = DirectEgressConfig{ID: id}
	err := m.syncSNAT(id, nil)
	if err == nil {
		_, err = m.replaceGuard(id, "")
	}
	if err != nil {
		entry.retry.fail(id, "cleanup", now, err)
		entry.status = DirectEgressStatus{State: "error", Error: err.Error()}
		m.store(id, entry)
		return err
	}
	m.forget(id)
	return nil
}
