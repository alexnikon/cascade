package gateway

import (
	"context"
	"errors"
	"fmt"
	"log"
	"net"
	"net/netip"
	"os/exec"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/alexnikon/cascade/internal/remoteclient"
	"github.com/alexnikon/cascade/internal/validate"
	"golang.org/x/sys/unix"
)

// Reserve a range well above Cascade's firewall marks and Linux's built-in tables.
const (
	firstHTTPProbeMark    = 0x43410000
	httpProbeRulePriority = "100"
)

var httpProbeMarks = struct {
	sync.Mutex
	inUse map[int]bool
}{inUse: make(map[int]bool)}

func acquireHTTPProbeMark() int {
	httpProbeMarks.Lock()
	defer httpProbeMarks.Unlock()
	mark := firstHTTPProbeMark
	for httpProbeMarks.inUse[mark] {
		mark++
	}
	httpProbeMarks.inUse[mark] = true
	return mark
}

func gatewayHTTPDialer(ctx context.Context, gw Gateway) (func(context.Context, string, string) (net.Conn, error), func(), error) {
	if err := validate.IfaceName(gw.Interface); err != nil {
		return nil, nil, err
	}
	mark := acquireHTTPProbeMark()
	table := strconv.Itoa(mark)
	var families []string
	var routeErrors error
	var mu sync.RWMutex
	closed := false

	cleanup := func() {
		mu.Lock()
		defer mu.Unlock()
		closed = true
		for _, family := range families {
			ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
			if err := probeIP(ctx, family, "route", "flush", "table", table); err != nil {
				log.Printf("gateway-monitor: %s: clear HTTP probe table: %v", gw.ID, err)
			}
			// The exact rule may be absent if setup stopped before adding it.
			_ = probeIP(ctx, family, "rule", "del", "pref", httpProbeRulePriority, "fwmark", table, "lookup", table)
			cancel()
		}
		httpProbeMarks.Lock()
		delete(httpProbeMarks.inUse, mark)
		httpProbeMarks.Unlock()
	}

	available := make(map[string]bool)
	isTunnel := strings.HasPrefix(gw.Interface, "wg") || strings.HasPrefix(gw.Interface, "awg")
	for _, f := range []struct{ ip, network, nextHop string }{
		{"-4", "tcp4", gw.GatewayIP},
		{"-6", "tcp6", gw.GatewayIPv6},
	} {
		if f.ip == "-6" && f.nextHop == "" && !interfaceHasGlobalIPv6(gw.Interface) {
			continue
		}
		route := []string{"route", "replace", "default", "dev", gw.Interface}
		if f.nextHop != "" && !isTunnel {
			nextHop, err := netip.ParseAddr(f.nextHop)
			if err != nil || nextHop.Is4() != (f.ip == "-4") || nextHop.Zone() != "" {
				cleanup()
				return nil, nil, fmt.Errorf("invalid HTTP probe next hop %q", f.nextHop)
			}
			route = append(route, "via", nextHop.String(), "onlink")
		}
		families = append(families, f.ip)
		// Remove the exact rule in case a previous Cascade process exited mid-probe.
		_ = probeIP(ctx, f.ip, "rule", "del", "pref", httpProbeRulePriority, "fwmark", table, "lookup", table)
		// Keep a terminal route if the kernel removes the device route during the probe.
		if err := probeIP(ctx, f.ip, "route", "replace", "unreachable", "default", "metric", "32760", "table", table); err != nil {
			routeErrors = errors.Join(routeErrors, err)
			continue
		}
		if err := probeIP(ctx, f.ip, append(route, "metric", "100", "table", table)...); err != nil {
			routeErrors = errors.Join(routeErrors, err)
			continue
		}
		if err := probeIP(ctx, f.ip, "rule", "add", "pref", httpProbeRulePriority, "fwmark", table, "lookup", table); err == nil {
			available[f.network] = true
		} else {
			routeErrors = errors.Join(routeErrors, err)
		}
	}
	if len(available) == 0 {
		cleanup()
		return nil, nil, fmt.Errorf("no HTTP probe route through %s: %w", gw.Interface, routeErrors)
	}
	deadline, hasDeadline := ctx.Deadline()
	return func(ctx context.Context, network, address string) (net.Conn, error) {
		mu.RLock()
		defer mu.RUnlock()
		if closed {
			return nil, errors.New("HTTP probe route closed")
		}
		// The HTTP transport can keep a dial alive independently of the request.
		if hasDeadline {
			var cancel context.CancelFunc
			ctx, cancel = context.WithDeadline(ctx, deadline)
			defer cancel()
		}
		return remoteclient.SafeDialContextWithControl(ctx, network, address, func(network string, conn syscall.RawConn) error {
			if !available[network] {
				return fmt.Errorf("no %s probe route through %s", network, gw.Interface)
			}
			var socketErr error
			err := conn.Control(func(fd uintptr) {
				socketErr = unix.BindToDevice(int(fd), gw.Interface)
				if socketErr == nil {
					socketErr = unix.SetsockoptInt(int(fd), unix.SOL_SOCKET, unix.SO_MARK, mark)
				}
			})
			return errors.Join(err, socketErr)
		})
	}, cleanup, nil
}

func interfaceHasGlobalIPv6(name string) bool {
	iface, err := net.InterfaceByName(name)
	if err != nil {
		return false
	}
	addresses, err := iface.Addrs()
	if err != nil {
		return false
	}
	for _, address := range addresses {
		prefix, err := netip.ParsePrefix(address.String())
		if err == nil && prefix.Addr().Is6() && prefix.Addr().IsGlobalUnicast() {
			return true
		}
	}
	return false
}

func probeIP(ctx context.Context, family string, args ...string) error {
	cmd := exec.CommandContext(ctx, "ip", append([]string{family}, args...)...)
	out, err := cmd.CombinedOutput()
	if err != nil {
		return fmt.Errorf("%s: %w: %s", cmd, err, strings.TrimSpace(string(out)))
	}
	return nil
}
