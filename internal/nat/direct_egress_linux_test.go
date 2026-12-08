package nat

import (
	"fmt"
	"os"
	"os/exec"
	"strings"
	"testing"
	"time"
)

func TestDirectEgressKernel(t *testing.T) {
	if os.Getenv("CASCADE_DIRECT_EGRESS_KERNEL_TEST") != "1" {
		t.Skip("requires a disposable Linux network namespace with nftables and ipset")
	}
	host := func(args ...string) error {
		out, err := exec.Command("ip", args...).CombinedOutput()
		if err != nil {
			return fmt.Errorf("ip %v: %w: %s", args, err, out)
		}
		return nil
	}
	router, client, wan, gateway := "eg-router", "eg-client", "eg-wan", "eg-gateway"
	for _, ns := range []string{router, client, wan, gateway} {
		if err := host("netns", "add", ns); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { _ = host("netns", "del", ns) })
	}
	inNS := func(ns, input, name string, args ...string) (string, error) {
		command := append([]string{"netns", "exec", ns, name}, args...)
		return runDirectCommand(input, "ip", command...)
	}
	must := func(ns, name string, args ...string) string {
		t.Helper()
		out, err := inNS(ns, "", name, args...)
		if err != nil {
			t.Fatalf("%s %s %v: %v", ns, name, args, err)
		}
		return out
	}
	link := func(ns, device, local, remote string) {
		t.Helper()
		if err := host("link", "add", device, "netns", router, "type", "veth", "peer", "name", "eth0", "netns", ns); err != nil {
			t.Fatal(err)
		}
		must(router, "ip", "addr", "add", local, "dev", device)
		must(ns, "ip", "addr", "add", remote, "dev", "eth0")
		must(router, "ip", "link", "set", device, "up")
		must(ns, "ip", "link", "set", "eth0", "up")
		must(ns, "ip", "link", "set", "lo", "up")
	}
	link(client, "wg11", "10.20.1.1/24", "10.20.1.3/24")
	link(wan, "net0", "192.0.2.1/24", "192.0.2.254/24")
	link(gateway, "wg12", "10.255.255.1/30", "10.255.255.2/30")
	must(router, "sysctl", "-qw", "net.ipv4.ip_forward=1", "net.ipv6.conf.all.forwarding=1", "net.ipv4.conf.all.rp_filter=0", "net.ipv4.conf.net0.rp_filter=0", "net.ipv4.conf.wg12.rp_filter=0")
	must(router, "ip", "route", "add", "default", "via", "192.0.2.254", "dev", "net0")
	must(client, "ip", "route", "add", "default", "via", "10.20.1.1")
	must(gateway, "ip", "route", "add", "10.20.1.0/24", "via", "10.255.255.1")
	for _, hostNS := range []string{gateway, wan} {
		must(hostNS, "ip", "addr", "add", "198.51.100.20/32", "dev", "lo")
	}
	must(wan, "ip", "addr", "add", "198.51.100.10/32", "dev", "lo")
	must(router, "ip", "-6", "addr", "add", "2001:db8:1::1/64", "dev", "wg11", "nodad")
	must(client, "ip", "-6", "addr", "add", "2001:db8:1::3/64", "dev", "eth0", "nodad")
	must(router, "ip", "-6", "addr", "add", "2001:db8:2::1/64", "dev", "net0", "nodad")
	must(wan, "ip", "-6", "addr", "add", "2001:db8:2::fe/64", "dev", "eth0", "nodad")
	must(router, "ip", "-6", "route", "add", "default", "via", "2001:db8:2::fe", "dev", "net0")
	must(wan, "ip", "-6", "route", "add", "2001:db8:1::/64", "via", "2001:db8:2::1")
	must(client, "ip", "-6", "route", "add", "default", "via", "2001:db8:1::1")
	must(router, "ip", "-6", "addr", "add", "2001:db8:3::1/64", "dev", "wg12", "nodad")
	must(gateway, "ip", "-6", "addr", "add", "2001:db8:3::2/64", "dev", "eth0", "nodad")
	must(gateway, "ip", "-6", "route", "add", "2001:db8:1::/64", "via", "2001:db8:3::1")
	must(router, "ip", "-6", "route", "add", "2001:db8:3::2/128", "dev", "wg12")
	must(router, "ip", "route", "add", "default", "via", "10.255.255.2", "table", "1000")
	must(router, "ip", "rule", "add", "fwmark", "1000", "table", "1000")
	must(router, "iptables-nft", "-t", "mangle", "-A", "PREROUTING", "-i", "wg11", "-d", "198.51.100.20", "-j", "MARK", "--set-mark", "1000")
	must(router, "iptables-nft", "-t", "nat", "-A", "POSTROUTING", "-s", "10.20.1.0/24", "-o", "net0", "-j", "MASQUERADE")

	cfg := DirectEgressConfig{ID: "wg11", Address: "10.20.1.1/24", IPv4: "192.0.2.2", Strict: true}
	makeManager := func() *directManager {
		return &directManager{entries: map[string]directRuntime{}, gateways: func() ([]string, error) { return []string{"wg12"}, nil }, run: func(input, command string, args ...string) (string, error) {
			return inNS(router, input, command, args...)
		}}
	}
	m := makeManager()
	t.Cleanup(func() { _ = m.remove(cfg.ID) })
	apply := func(state string) {
		t.Helper()
		if err := m.reconcile(cfg); err != nil || m.entries[cfg.ID].status.State != state {
			t.Fatalf("reconcile: %v; status: %+v", err, m.entries[cfg.ID].status)
		}
	}
	ping := func(family, dest string, want bool) {
		t.Helper()
		out, err := inNS(client, "", "ping", family, "-c", "1", "-W", "1", dest)
		if (err == nil) != want {
			t.Fatalf("ping %s: %v, want success=%v: %s", dest, err, want, out)
		}
	}
	russian, foreign := "198.51.100.10", "198.51.100.20"
	ping("-4", russian, true)
	time.Sleep(2 * time.Second) // Allow veth link-local DAD to finish.
	ping("-6", "2001:db8:2::fe", true)
	must(router, "ip", "addr", "add", "192.0.2.2/24", "dev", "net0")
	apply("error") // Missing ru_ips must not fall through to MASQUERADE.
	ping("-4", russian, false)
	ping("-4", foreign, true)
	ping("-6", "2001:db8:2::fe", false)
	ping("-6", "2001:db8:3::2", true)
	must(router, "ipset", "create", "ru_ips", "hash:net")
	must(router, "ipset", "add", "ru_ips", russian)
	apply("applied")
	apply("applied")
	m = makeManager() // New process state, kernel rules survive.
	apply("applied")
	nat := must(router, "iptables-nft", "-t", "nat", "-S", "POSTROUTING")
	if strings.Count(nat, "cascade_egress_wg11") != 1 {
		t.Fatalf("expected one owned SNAT rule: %s", nat)
	}
	ping("-4", russian, true)
	ping("-4", foreign, true)
	flows := must(router, "conntrack", "-L", "-f", "ipv4", "-s", "10.20.1.3", "-d", russian)
	if !strings.Contains(flows, "dst=192.0.2.2") {
		t.Fatalf("missing direct NAT binding: %s", flows)
	}
	must(router, "ip", "addr", "del", "192.0.2.2/24", "dev", "net0")
	ping("-4", russian, false) // The kernel guard catches loss before a poll.
	apply("error")
	ping("-4", foreign, true)
	must(router, "ip", "addr", "add", "192.0.2.2/24", "dev", "net0")
	apply("applied")
	ping("-4", russian, true)
	must(router, "ip", "addr", "add", "192.0.2.3/24", "dev", "net0")
	cfg.IPv4 = "192.0.2.3"
	apply("applied")
	ping("-4", russian, true)
	flows = must(router, "conntrack", "-L", "-f", "ipv4", "-s", "10.20.1.3", "-d", russian)
	if !strings.Contains(flows, "dst=192.0.2.3") {
		t.Fatalf("missing replacement NAT binding: %s", flows)
	}
	must(router, "ip", "route", "replace", "default", "via", "192.0.2.254", "table", "1000")
	ping("-4", foreign, false) // Existing WAN fallback cannot use primary IPv4.
	if err := m.remove(cfg.ID); err != nil {
		t.Fatal(err)
	}
	ping("-4", foreign, true)
	ping("-4", russian, true)
	ping("-6", "2001:db8:2::fe", true)
}
