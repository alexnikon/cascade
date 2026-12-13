package nat

import (
	"context"
	"errors"
	"fmt"
	"os/exec"
	"strings"
	"syscall"
	"testing"
	"time"
)

func TestDirectEgressCommandErrors(t *testing.T) {
	tests := []struct {
		name, script string
		retry        bool
	}{
		{"signal", "ulimit -c 0; kill -s SEGV $$", false},
		{"invalid rule", "echo 'syntax error' >&2; exit 1", false},
		{"busy", "echo 'Resource temporarily unavailable' >&2; exit 1", true},
		{"timeout", "exec sleep 60", true},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			timeout := 5 * time.Second
			if tc.name == "timeout" {
				timeout = 150 * time.Millisecond
			}
			start := time.Now()
			_, err := runDirectCommandTimeout(timeout, "", "sh", "-c", tc.script)
			if err == nil || retryableDirectError(err) != tc.retry {
				t.Fatalf("retryable=%v, error=%v", retryableDirectError(err), err)
			}
			if tc.name == "signal" {
				var exit *exec.ExitError
				if !errors.As(err, &exit) || exit.Sys().(syscall.WaitStatus).Signal() != syscall.SIGSEGV {
					t.Fatalf("missing SIGSEGV: %v", err)
				}
			}
			if tc.name == "timeout" && (!errors.Is(err, context.DeadlineExceeded) || time.Since(start) > 2*time.Second) {
				t.Fatalf("timeout was not bounded: %v after %v", err, time.Since(start))
			}
		})
	}
}

type directFixture struct {
	manager     *directManager
	guards      map[string]string
	snat        []string
	batch       func(string) error
	lookup      error
	insert      error
	writes      int
	guardWrites int
}

func newDirectFixture(t *testing.T) *directFixture {
	t.Helper()
	f := &directFixture{guards: map[string]string{}}
	f.manager = &directManager{entries: map[string]directRuntime{}, run: func(input, command string, args ...string) (string, error) {
		switch command {
		case "ip":
			switch strings.Join(args, " ") {
			case "-j -4 route show table main default":
				return `[{"dev":"net0"}]`, nil
			case "-j -4 route get 1.1.1.1":
				return `[{"dev":"net0","prefsrc":"192.0.2.1"}]`, nil
			case "-j -6 route show table main default":
				return `[]`, nil
			case "-j -4 address show dev net0":
				return `[{"addr_info":[{"local":"192.0.2.2"},{"local":"192.0.2.3"}]}]`, nil
			}
		case "nft":
			if strings.Join(args, " ") == "list tables" {
				if f.lookup != nil {
					return "", f.lookup
				}
				var lines []string
				for table := range f.guards {
					lines = append(lines, "table inet "+table)
				}
				return strings.Join(lines, "\n"), nil
			}
			f.writes++
			f.guardWrites++
			if f.batch != nil {
				if err := f.batch(input); err != nil {
					return "", err
				}
			}
			for _, line := range strings.Split(input, "\n") {
				fields := strings.Fields(line)
				if len(fields) == 4 && fields[0] == "delete" {
					delete(f.guards, fields[3])
				} else if len(fields) == 4 && fields[0] == "table" {
					f.guards[fields[2]] = input
				}
			}
			return "", nil
		case "iptables-nft":
			switch args[4] {
			case "-S":
				return strings.Join(f.snat, "\n"), nil
			case "-I":
				f.writes++
				if f.insert != nil {
					return "", f.insert
				}
				f.snat = append([]string{"-A POSTROUTING " + strings.Join(args[7:], " ")}, f.snat...)
				return "", nil
			case "-D":
				f.writes++
				want := "-A POSTROUTING " + strings.Join(args[6:], " ")
				for i, rule := range f.snat {
					if rule == want {
						f.snat = append(f.snat[:i], f.snat[i+1:]...)
						return "", nil
					}
				}
				t.Fatalf("attempted deletion of an unowned SNAT: %s", want)
			}
		}
		t.Fatalf("unexpected helper: %s %v", command, args)
		return "", nil
	}}
	return f
}

func testDirectConfig() DirectEgressConfig {
	return DirectEgressConfig{ID: "wg11", Address: "10.20.1.1/24", IPv4: "192.0.2.2", Strict: true}
}

func TestDirectEgressRejectedGuardDoesNotLeaveCleanup(t *testing.T) {
	for _, committed := range []bool{false, true} {
		name := "no commit"
		if committed {
			name = "commit before helper died"
		}
		t.Run(name, func(t *testing.T) {
			f := newDirectFixture(t)
			cfg := testDirectConfig()
			_, crash := runDirectCommand("", "sh", "-c", "ulimit -c 0; kill -s SEGV $$")
			f.batch = func(input string) error {
				if strings.HasPrefix(input, "table inet ") {
					if committed {
						f.guards[directTable(cfg.ID)] = input
					}
					return crash
				}
				return nil
			}
			if err := f.manager.reconcile(cfg); err == nil {
				t.Fatal("accepted a crashed guard command")
			}
			if entry, _ := f.manager.entry(cfg.ID); entry.status.GuardActive || entry.status.ReconcileErrors != 1 {
				t.Fatalf("rejected guard state: %+v", entry.status)
			}
			if err := f.manager.remove(cfg.ID); err != nil {
				t.Fatal(err)
			}
			if _, exists := f.manager.entry(cfg.ID); exists || len(f.guards) != 0 {
				t.Fatal("rejected update retained kernel objects or a cleanup job")
			}
			want := 1
			if committed {
				want++
			}
			if f.guardWrites != want {
				t.Fatalf("guard mutations=%d, want %d", f.guardWrites, want)
			}
		})
	}
}

func TestDirectEgressSNATFailureStaysGuardedAndRetries(t *testing.T) {
	f := newDirectFixture(t)
	cfg := testDirectConfig()
	now := time.Unix(100, 0)
	f.insert = &directCommandError{command: "iptables-nft", cause: syscall.EAGAIN}
	if err := f.manager.reconcileAt(cfg, now, true); err != nil {
		t.Fatal(err)
	}
	entry, _ := f.manager.entry(cfg.ID)
	if entry.status.State != "error" || !entry.status.AddressKnown || !entry.status.AddressPresent || !entry.status.GuardActive || entry.status.SNATApplied || entry.status.ReconcileErrors != 1 || len(f.guards) != 1 || len(f.snat) != 0 {
		t.Fatalf("failed SNAT was not guarded: %+v", entry.status)
	}
	f.manager.poll(cfg.ID, now.Add(2*time.Second), entry.topology)
	if f.writes != 2 {
		t.Fatal("retried before backoff")
	}
	f.manager.poll(cfg.ID, now.Add(5*time.Second), entry.topology)
	entry, _ = f.manager.entry(cfg.ID)
	if entry.retry.delay != 10*time.Second {
		t.Fatalf("unexpected backoff %v", entry.retry.delay)
	}
	f.insert = nil
	f.manager.poll(cfg.ID, now.Add(6*time.Second), "WAN changed")
	entry, _ = f.manager.entry(cfg.ID)
	if entry.status.State != "applied" || !entry.status.SNATApplied || !entry.status.GuardActive || entry.status.ReconcileErrors != 2 || len(f.snat) != 1 || f.guardWrites != 1 {
		t.Fatalf("topology change did not recover SNAT while retaining its guard: %+v", entry.status)
	}
}

func TestDirectEgressDropCounterSurvivesKernelReset(t *testing.T) {
	var raw uint64 = 4
	m := &directManager{entries: map[string]directRuntime{}, run: func(_ string, command string, args ...string) (string, error) {
		if command != "nft" || strings.Join(args, " ") != "-j list table inet cascade_egress_wg11" {
			t.Fatalf("unexpected command: %s %v", command, args)
		}
		return fmt.Sprintf(`{"nftables":[{"rule":{"expr":[{"counter":{"packets":%d}},{"drop":null}]}},{"rule":{"expr":[{"counter":{"packets":50}},{"return":null}]}}]}`, raw), nil
	}}
	m.store("wg11", directRuntime{status: DirectEgressStatus{GuardActive: true}})
	now := time.Unix(100, 0)
	for _, sample := range []struct{ packets, total uint64 }{{4, 4}, {7, 7}, {2, 9}} {
		raw = sample.packets
		m.sampleDrops("wg11", now)
		entry, _ := m.entry("wg11")
		if entry.status.DroppedPackets != sample.total {
			t.Fatalf("got %d, want %d", entry.status.DroppedPackets, sample.total)
		}
		now = now.Add(31 * time.Second)
	}
}

func TestDirectEgressMissingWANAddressKeepsGuard(t *testing.T) {
	f := newDirectFixture(t)
	original := f.manager.run
	f.manager.run = func(input, command string, args ...string) (string, error) {
		if command == "ip" && strings.Join(args, " ") == "-j -4 address show dev net0" {
			return `[{"addr_info":[]}]`, nil
		}
		return original(input, command, args...)
	}
	if err := f.manager.reconcile(testDirectConfig()); err != nil {
		t.Fatal(err)
	}
	entry, _ := f.manager.entry("wg11")
	if !entry.status.AddressKnown || entry.status.AddressPresent || entry.status.SNATApplied || !entry.status.GuardActive || entry.status.State != "error" {
		t.Fatalf("missing address state: %+v", entry.status)
	}
}

func TestDirectEgressFailedRemovalDoesNotRetryPermanentFailure(t *testing.T) {
	f := newDirectFixture(t)
	cfg := testDirectConfig()
	if err := f.manager.reconcile(cfg); err != nil {
		t.Fatal(err)
	}
	f.batch = func(input string) error {
		if input == "delete table inet "+directTable(cfg.ID)+"\n" {
			return &directCommandError{command: "nft", cause: errors.New("exit status 1"), output: "syntax error"}
		}
		return nil
	}
	if err := f.manager.remove(cfg.ID); err == nil {
		t.Fatal("expected removal failure")
	}
	entry, _ := f.manager.entry(cfg.ID)
	writes := f.writes
	for i := 0; i < 10; i++ {
		f.manager.poll(cfg.ID, time.Now().Add(time.Duration(i)*time.Minute), entry.topology)
	}
	if f.writes != writes || len(f.guards) != 1 {
		t.Fatal("permanent failure retried or lost existing Strict Egress")
	}
	other := DirectEgressConfig{ID: "wg13", Address: "10.20.2.1/24", IPv4: "192.0.2.3", Strict: true}
	if err := f.manager.reconcile(other); err != nil {
		t.Fatal(err)
	}
	if e, _ := f.manager.entry(other.ID); e.status.State != "applied" {
		t.Fatalf("unrelated interface affected: %+v", e.status)
	}
}

func TestDirectEgressBackoffIsCapped(t *testing.T) {
	var retry directRetry
	now := time.Unix(100, 0)
	for i := 0; i < 15; i++ {
		retry.fail("test", "unchanged", now, context.DeadlineExceeded)
	}
	if retry.delay != 2*time.Minute || retry.ready(now.Add(time.Minute), "unchanged", false) {
		t.Fatalf("bad backoff: %+v", retry)
	}
}

func TestDirectEgressFailedTableReadSkipsRollbackMutation(t *testing.T) {
	f := newDirectFixture(t)
	cfg := testDirectConfig()
	_, f.lookup = runDirectCommand("", "sh", "-c", "ulimit -c 0; kill -s SEGV $$")
	if err := f.manager.set(cfg, true); err == nil {
		t.Fatal("expected a failed preflight")
	}
	if err := f.manager.set(DirectEgressConfig{ID: cfg.ID}, true); err != nil {
		t.Fatalf("rollback attempted a second operation after read-only failure: %v", err)
	}
	if _, exists := f.manager.entry(cfg.ID); exists || f.writes != 0 {
		t.Fatal("failed read left mutations or pending work")
	}
}
