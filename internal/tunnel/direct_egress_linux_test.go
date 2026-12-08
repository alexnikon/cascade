package tunnel

import (
	"bytes"
	"context"
	"net"
	"os"
	"os/exec"
	"strings"
	"testing"
	"time"

	"github.com/alexnikon/cascade/internal/aliases"
	"github.com/alexnikon/cascade/internal/db"
	"github.com/alexnikon/cascade/internal/nat"
	"github.com/alexnikon/cascade/internal/peer"
)

func TestDirectEgressInterfaceLifecycle(t *testing.T) {
	if os.Getenv("CASCADE_DIRECT_EGRESS_KERNEL_TEST") != "1" {
		t.Skip("requires a disposable Linux network namespace")
	}
	if err := db.Init(t.TempDir()); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(db.Close)
	aliases.SetInstance(aliases.New(nil))
	run := func(name string, args ...string) string {
		t.Helper()
		out, err := exec.Command(name, args...).CombinedOutput()
		if err != nil {
			t.Fatalf("%s %v: %v: %s", name, args, err, out)
		}
		return string(out)
	}
	run("ip", "link", "add", "net0", "type", "dummy")
	t.Cleanup(func() { run("ip", "link", "del", "net0") })
	run("ip", "link", "set", "net0", "up")
	for _, ip := range []string{"192.0.2.1/24", "192.0.2.2/24", "192.0.2.3/24"} {
		run("ip", "addr", "add", ip, "dev", "net0")
	}
	run("ip", "route", "add", "default", "via", "192.0.2.254", "dev", "net0", "src", "192.0.2.1")
	run("ipset", "create", "ru_ips", "hash:net")
	t.Cleanup(func() { run("ipset", "destroy", "ru_ips") })
	keys, err := peer.GenerateKeys("wg")
	if err != nil {
		t.Fatal(err)
	}
	iface, err := Create(InterfaceInput{
		ID: "wg11", Address: "10.20.1.1/24", ListenPort: 2300, Protocol: "wireguard-1.0",
		PrivateKey: keys.PrivateKey, PublicKey: keys.PublicKey,
		DirectEgressIPv4: "192.0.2.2", StrictEgress: true,
	})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if iface != nil && iface.Enabled {
			_ = iface.Stop()
		}
	})
	if err := iface.Start(); err != nil {
		t.Fatal(err)
	}
	assertRules := func(target string) {
		t.Helper()
		out := run("iptables-nft", "-t", "nat", "-S", "POSTROUTING")
		if target == "" {
			if strings.Contains(out, "cascade_egress_wg11") {
				t.Fatalf("owned SNAT survived: %s", out)
			}
			return
		}
		if strings.Count(out, "cascade_egress_wg11") != 1 || !strings.Contains(out, "--to-source "+target) {
			t.Fatalf("unexpected NAT rules: %s", out)
		}
		rules := run("nft", "list", "table", "inet", "cascade_egress_wg11")
		if !strings.Contains(rules, target) {
			t.Fatalf("strict guard does not follow address: %s", rules)
		}
	}
	ctx, cancel := context.WithCancel(context.Background())
	watcherDone := make(chan struct{})
	go func() {
		defer close(watcherDone)
		nat.WatchDirectEgress(ctx)
	}()
	defer func() {
		cancel()
		<-watcherDone
	}()
	waitState := func(state string) {
		t.Helper()
		deadline := time.Now().Add(8 * time.Second)
		for time.Now().Before(deadline) {
			if nat.DirectEgressState("wg11").State == state {
				return
			}
			time.Sleep(100 * time.Millisecond)
		}
		t.Fatalf("watcher did not reach %s: %+v", state, nat.DirectEgressState("wg11"))
	}
	run("ip", "addr", "del", "192.0.2.2/24", "dev", "net0")
	waitState("error")
	assertRules("")
	run("ip", "addr", "add", "192.0.2.2/24", "dev", "net0")
	waitState("applied")
	assertRules("192.0.2.2")
	const path = "/etc/amnezia/amneziawg/wg11.conf"
	config, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	device, err := net.InterfaceByName("wg11")
	if err != nil {
		t.Fatal(err)
	}
	endpoint := iface.ExportInterfaceParams("192.0.2.1").Endpoint
	replacement := "192.0.2.3"
	if err := iface.Update(InterfaceUpdate{DirectEgressIPv4: &replacement}); err != nil {
		t.Fatal(err)
	}
	assertRules(replacement)
	if err := iface.doReload(); err != nil {
		t.Fatal(err)
	}
	assertRules(replacement)
	current, err := net.InterfaceByName("wg11")
	if err != nil || current.Index != device.Index {
		t.Fatalf("egress update or reload recreated the device: %v", err)
	}
	after, err := os.ReadFile(path)
	if err != nil || !bytes.Equal(config, after) || iface.ExportInterfaceParams("192.0.2.1").Endpoint != endpoint {
		t.Fatalf("egress update changed tunnel config or endpoint: %v", err)
	}
	if err := iface.Stop(); err != nil {
		t.Fatal(err)
	}
	assertRules("")
	iface, err = LoadInterface("wg11")
	if err != nil {
		t.Fatal(err)
	}
	if err := iface.Start(); err != nil {
		t.Fatal(err)
	}
	assertRules(replacement)
	noIP, strict := "", false
	if err := iface.Update(InterfaceUpdate{DirectEgressIPv4: &noIP, StrictEgress: &strict}); err != nil {
		t.Fatal(err)
	}
	assertRules("")
	nat := run("iptables-nft", "-t", "nat", "-S", "POSTROUTING")
	if !strings.Contains(nat, "-s 10.20.1.0/24 -o net0 -j MASQUERADE") {
		t.Fatalf("legacy MASQUERADE missing: %s", nat)
	}
	strict = true
	if err := iface.Update(InterfaceUpdate{DirectEgressIPv4: &replacement, StrictEgress: &strict}); err != nil {
		t.Fatal(err)
	}
	if err := iface.Delete(); err != nil {
		t.Fatal(err)
	}
	assertRules("")
}
