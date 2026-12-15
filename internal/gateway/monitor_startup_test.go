package gateway

import (
	"testing"
	"time"
)

func TestMonitorProbesWaitForNetworkReadiness(t *testing.T) {
	state := &monitorState{stopCh: make(chan struct{})}
	ready := make(chan struct{})
	probed := make(chan struct{}, 1)
	state.runProbe(ready, time.Hour, func() { probed <- struct{}{} })
	t.Cleanup(func() {
		close(state.stopCh)
		state.wg.Wait()
	})

	select {
	case <-probed:
		t.Fatal("probe ran before the network was ready")
	case <-time.After(25 * time.Millisecond):
	}

	close(ready)
	select {
	case <-probed:
	case <-time.After(time.Second):
		t.Fatal("first probe did not run after the network became ready")
	}
}

func TestMonitorWaitsForBothFailuresUnderAnyRule(t *testing.T) {
	testCases := []struct {
		icmp, http []probe
		want       string
	}{
		{nil, nil, "unknown"},
		{[]probe{{}, {}, {}}, []probe{{}, {}}, "unknown"},
		{[]probe{{}, {}}, []probe{{}, {}, {}}, "unknown"},
		{[]probe{{}, {}, {}}, []probe{{}, {}, {}}, "down"},
		{[]probe{{}, {}, {}}, []probe{{success: true}, {success: true}, {success: true}}, "healthy"},
	}
	gw := Gateway{MonitorRule: "any", MonitorHttp: MonitorHttpConfig{URL: "https://example.com"}}
	for _, tc := range testCases {
		state := &monitorState{icmpProbes: tc.icmp, httpProbes: tc.http}
		recomputeStatus(gw, state, 30, 95, 90)
		if state.status.Status != tc.want {
			t.Errorf("ICMP %v and HTTP %v gave %s, want %s", tc.icmp, tc.http, state.status.Status, tc.want)
		}
	}
}
