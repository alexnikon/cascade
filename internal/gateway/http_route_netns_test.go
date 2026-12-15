//go:build linux && netns

package gateway

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"strconv"
	"strings"
	"testing"
	"time"
)

func TestHTTPProbeGatewayRouting(t *testing.T) {
	switch os.Getenv("CASCADE_HTTP_PROBE_TEST_ROLE") {
	case "server":
		status, err := strconv.Atoi(os.Getenv("CASCADE_HTTP_PROBE_TEST_STATUS"))
		if err != nil {
			t.Fatal(err)
		}
		t.Fatal(http.ListenAndServe(":18081", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path == "/" {
				http.Redirect(w, r, "/health", http.StatusFound)
				return
			}
			w.WriteHeader(status)
		})))
	case "probe":
		testHTTPProbeInNamespace(t)
	case "nat":
		gw := Gateway{Interface: "gwtest", GatewayIP: "10.77.0.2", MonitorHttp: MonitorHttpConfig{
			URL: "http://198.51.100.11:18081/", Timeout: 1,
		}}
		code, _, err := ProbeGatewayHTTP(gw)
		if os.Getenv("CASCADE_HTTP_PROBE_TEST_NAT") == "enabled" {
			if code != 201 || err != nil {
				t.Fatalf("with transit NAT: got %d, %v, want 201", code, err)
			}
		} else {
			resp, directErr := (&http.Client{Timeout: time.Second}).Get(gw.MonitorHttp.URL)
			if directErr != nil {
				t.Fatalf("direct path: %v", directErr)
			}
			resp.Body.Close()
			if resp.StatusCode != 201 || code != 0 || err == nil {
				t.Fatalf("without transit NAT: direct=%d, gateway=%d, %v", resp.StatusCode, code, err)
			}
		}
	default:
		if os.Geteuid() != 0 {
			t.Skip("network namespace test requires root")
		}
		testHTTPProbeTopology(t)
	}
}

func testHTTPProbeTopology(t *testing.T) {
	prefix := fmt.Sprintf("csc-http-%d", os.Getpid())
	router, gateway, decoy := prefix+"-r", prefix+"-g", prefix+"-d"
	binary, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	ip := func(args ...string) {
		t.Helper()
		if output, err := exec.Command("ip", args...).CombinedOutput(); err != nil {
			t.Fatalf("ip %s: %v: %s", strings.Join(args, " "), err, output)
		}
	}
	for _, ns := range []string{router, gateway, decoy} {
		ip("netns", "add", ns)
		t.Cleanup(func() { _ = exec.Command("ip", "netns", "del", ns).Run() })
		ip("-n", ns, "link", "set", "lo", "up")
	}
	for i, ns := range []string{gateway, decoy} {
		device := []string{"gwtest", "dectest"}[i]
		v4 := fmt.Sprintf("10.77.%d.", i)
		v6 := fmt.Sprintf("fd77:%d::", i)
		ip("link", "add", device, "netns", router, "type", "veth", "peer", "name", "peer", "netns", ns)
		ip("-n", router, "addr", "add", v4+"1/24", "dev", device)
		ip("-n", ns, "addr", "add", v4+"2/24", "dev", "peer")
		ip("-n", router, "addr", "add", v6+"1/64", "dev", device, "nodad")
		ip("-n", ns, "addr", "add", v6+"2/64", "dev", "peer", "nodad")
		ip("-n", router, "link", "set", device, "up")
		ip("-n", ns, "link", "set", "peer", "up")
		ip("-n", ns, "addr", "add", "198.51.100.10/32", "dev", "lo")
		ip("-n", ns, "addr", "add", "2001:db8::10/128", "dev", "lo", "nodad")

		cmd := exec.Command("ip", "netns", "exec", ns, binary, "-test.run=^TestHTTPProbeGatewayRouting$")
		cmd.Env = append(os.Environ(), "CASCADE_HTTP_PROBE_TEST_ROLE=server",
			fmt.Sprintf("CASCADE_HTTP_PROBE_TEST_STATUS=%d", 200+i))
		if err := cmd.Start(); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() {
			_ = cmd.Process.Kill()
			_ = cmd.Wait()
		})
	}
	ip("-n", router, "route", "add", "default", "via", "10.77.1.2")
	ip("-n", router, "-6", "route", "add", "default", "via", "fd77:1::2")

	cmd := exec.Command("ip", "netns", "exec", router, binary, "-test.run=^TestHTTPProbeGatewayRouting$", "-test.v")
	cmd.Env = append(os.Environ(), "CASCADE_HTTP_PROBE_TEST_ROLE=probe")
	if output, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("namespace probe: %v\n%s", err, output)
	} else {
		t.Log(string(output))
	}
	if _, err := exec.LookPath("iptables-nft"); err != nil {
		t.Fatal(err)
	}
	ip("link", "add", "wan", "netns", gateway, "type", "veth", "peer", "name", "outside", "netns", decoy)
	ip("-n", gateway, "addr", "add", "10.77.2.1/24", "dev", "wan")
	ip("-n", decoy, "addr", "add", "10.77.2.2/24", "dev", "outside")
	ip("-n", gateway, "link", "set", "wan", "up")
	ip("-n", decoy, "link", "set", "outside", "up")
	ip("-n", decoy, "addr", "add", "198.51.100.11/32", "dev", "lo")
	ip("-n", gateway, "route", "add", "198.51.100.11/32", "via", "10.77.2.2")
	ip("netns", "exec", gateway, "sysctl", "-w", "net.ipv4.ip_forward=1")
	for _, nat := range []string{"disabled", "enabled"} {
		if nat == "enabled" {
			ip("netns", "exec", gateway, "iptables-nft", "-t", "nat", "-A", "POSTROUTING",
				"-s", "10.77.0.1/32", "-o", "wan", "-j", "MASQUERADE")
		}
		cmd := exec.Command("ip", "netns", "exec", router, binary, "-test.run=^TestHTTPProbeGatewayRouting$")
		cmd.Env = append(os.Environ(), "CASCADE_HTTP_PROBE_TEST_ROLE=nat", "CASCADE_HTTP_PROBE_TEST_NAT="+nat)
		if output, err := cmd.CombinedOutput(); err != nil {
			t.Fatalf("transit NAT %s: %v\n%s", nat, err, output)
		}
		t.Logf("transit NAT %s: verified", nat)
	}
}

func testHTTPProbeInNamespace(t *testing.T) {
	gw := Gateway{Interface: "gwtest", GatewayIP: "10.77.0.2", GatewayIPv6: "fd77::2"}
	urls := []string{"http://198.51.100.10:18081/", "http://[2001:db8::10]:18081/"}
	probe := func(url string) (int, error) {
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
		if err != nil {
			t.Fatal(err)
		}
		status, _, err := requestThroughGateway(req, gw)
		return status, err
	}
	for _, linkState := range []string{"up", "down", "up"} {
		t.Logf("gateway link %s", linkState)
		if output, err := exec.Command("ip", "link", "set", gw.Interface, linkState).CombinedOutput(); err != nil {
			t.Fatalf("set gateway link %s: %v: %s", linkState, err, output)
		}
		if linkState == "up" {
			if output, err := exec.Command("ip", "-6", "addr", "replace", "fd77::1/64", "dev", gw.Interface, "nodad").CombinedOutput(); err != nil {
				t.Fatalf("restore IPv6 address: %v: %s", err, output)
			}
		}
		for _, url := range urls {
			for deadline := time.Now().Add(5 * time.Second); ; {
				client := &http.Client{Timeout: time.Second, Transport: &http.Transport{DisableKeepAlives: true}}
				resp, err := client.Get(url)
				if err == nil {
					_, _ = io.Copy(io.Discard, resp.Body)
					resp.Body.Close()
					if resp.StatusCode != 201 {
						t.Fatalf("default path to %s: got %d, want 201", url, resp.StatusCode)
					}
					break
				}
				if time.Now().After(deadline) {
					t.Fatalf("default path to %s failed: %v", url, err)
				}
				time.Sleep(50 * time.Millisecond)
			}
			status, err := probe(url)
			if linkState == "down" {
				if status != 0 || err == nil {
					t.Fatalf("unavailable gateway to %s: got %d, %v", url, status, err)
				}
			} else if status != 200 || err != nil {
				out, _ := exec.Command("ip", "-6", "addr", "show", "dev", gw.Interface).CombinedOutput()
				t.Fatalf("gateway to %s after link %s: got %d, %v, want 200: %s", url, linkState, status, err, out)
			}
		}
	}
	for _, family := range []string{"-4", "-6"} {
		out, err := exec.Command("ip", family, "rule", "show").CombinedOutput()
		if err != nil || strings.Contains(string(out), "fwmark") {
			t.Fatalf("probe policy rules remained for %s: %v: %s", family, err, out)
		}
	}
}
