// Package api — HTTP-level tests for PUT /api/settings.
//
// Tests cover explicit validation added in the quick-create feature:
//   - portPool: invalid values return 400 with a message; valid values return 200
//   - subnetPool: host-bits-set and non-CIDR values return 400; valid CIDR returns 200
//   - Other fields (dns, routerName, …) pass through without 400
//
// These complement the unit tests in internal/settings/settings_test.go which
// cover ParsePortPool and isValidSettingValue at the model layer.
package api

import (
	"encoding/json"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/gofiber/fiber/v2"

	"github.com/alexnikon/cascade/internal/db"
	"github.com/alexnikon/cascade/internal/dnsalias"
	"github.com/alexnikon/cascade/internal/prometheusmetrics"
	"github.com/alexnikon/cascade/internal/remotes"
	"github.com/alexnikon/cascade/internal/settings"
	"github.com/alexnikon/cascade/internal/tokens"
	"github.com/alexnikon/cascade/internal/users"
)

// ── Harness ───────────────────────────────────────────────────────────────────

// settingsTestApp is a minimal Fiber application with the settings routes
// registered behind AuthMiddleware.  A single "owner" user is pre-created
// with a raw API token that can be passed to ta.do().
type settingsTestApp struct {
	app           *fiber.App
	token         string // raw Bearer token for the owner user
	metrics       *prometheusmetrics.Manager
	metricsServer *prometheusmetrics.Server
	metricsPort   int
	dataDir       string
}

func newSettingsTestApp(t *testing.T) *settingsTestApp {
	t.Helper()

	dir, err := os.MkdirTemp("", "cascade-settings-api-test-*")
	if err != nil {
		t.Fatalf("TempDir: %v", err)
	}
	if err := db.Init(dir); err != nil {
		t.Fatalf("db.Init: %v", err)
	}
	t.Cleanup(func() {
		db.Close()
		os.RemoveAll(dir)
	})

	InitAuth() // initialise session store

	owner, err := users.Create("owner", "ownerpass1")
	if err != nil {
		t.Fatalf("Create owner: %v", err)
	}
	_, rawToken, err := tokens.Create(owner.ID, "settings-test-token")
	if err != nil {
		t.Fatalf("tokens.Create: %v", err)
	}

	app := fiber.New(fiber.Config{
		DisableStartupMessage: true,
		ErrorHandler: func(c *fiber.Ctx, err error) error {
			code := fiber.StatusInternalServerError
			msg := err.Error()
			if e, ok := err.(*fiber.Error); ok {
				code = e.Code
				msg = e.Message
			}
			return c.Status(code).JSON(fiber.Map{"error": msg})
		},
	})

	api := app.Group("/api", AuthMiddleware)
	RegisterSettings(api)
	metricsManager, err := prometheusmetrics.NewManager(db.DB(), prometheusmetrics.Config{ConnectedPeerThreshold: 3 * time.Minute, HistoryEnabled: true})
	if err != nil {
		t.Fatalf("NewManager: %v", err)
	}
	metricsServer := prometheusmetrics.NewServer(metricsManager, prometheusmetrics.NewCollector(nil, nil, db.DB(), "test", "test", 3*time.Minute))
	RegisterMetricsSettings(api, metricsManager, metricsServer)
	metricsPort := availableMetricsPort(t)
	t.Cleanup(func() { _ = metricsServer.Shutdown() })

	return &settingsTestApp{app: app, token: rawToken, metrics: metricsManager, metricsServer: metricsServer, metricsPort: metricsPort, dataDir: dir}
}

func availableMetricsPort(t *testing.T) int {
	t.Helper()
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer listener.Close()
	return listener.Addr().(*net.TCPAddr).Port
}

// put is a convenience wrapper: PUT /api/settings with JSON body.
func (sta *settingsTestApp) put(t *testing.T, body any) *http.Response {
	t.Helper()
	ta := &testApp{app: sta.app, adminToken: sta.token}
	return ta.do("PUT", "/api/settings", sta.token, body)
}

// ── portPool validation ───────────────────────────────────────────────────────

func TestPutSettings_PortPool_Valid_Returns200(t *testing.T) {
	sta := newSettingsTestApp(t)

	resp := sta.put(t, map[string]any{"portPool": "51831-51840"})
	if resp.StatusCode != http.StatusOK {
		body := decodeBody(resp)
		t.Errorf("valid portPool: expected 200, got %d; body=%v", resp.StatusCode, body)
	}
	body := decodeBody(resp)
	if body["portPool"] != "51831-51840" {
		t.Errorf("portPool in response = %v, want '51831-51840'", body["portPool"])
	}
}

func TestPutSettings_PortPool_PrivilegedPort_Returns200(t *testing.T) {
	// Ports 1–1023 must be accepted (Docker/root context).
	sta := newSettingsTestApp(t)

	resp := sta.put(t, map[string]any{"portPool": "433-442"})
	if resp.StatusCode != http.StatusOK {
		body := decodeBody(resp)
		t.Errorf("privileged portPool 433-442: expected 200, got %d; body=%v", resp.StatusCode, body)
	}
}

func TestPutSettings_PortPool_Port0_Returns400(t *testing.T) {
	sta := newSettingsTestApp(t)

	resp := sta.put(t, map[string]any{"portPool": "0"})
	if resp.StatusCode != http.StatusBadRequest {
		t.Errorf("portPool=0: expected 400, got %d", resp.StatusCode)
	}
	body := decodeBody(resp)
	errMsg, _ := body["error"].(string)
	if errMsg == "" {
		t.Error("expected non-empty error message in body")
	}
}

func TestPutSettings_PortPool_NotAPort_Returns400(t *testing.T) {
	sta := newSettingsTestApp(t)

	resp := sta.put(t, map[string]any{"portPool": "not-a-port"})
	if resp.StatusCode != http.StatusBadRequest {
		t.Errorf("portPool=not-a-port: expected 400, got %d", resp.StatusCode)
	}
}

func TestPutSettings_PortPool_AboveMax_Returns400(t *testing.T) {
	sta := newSettingsTestApp(t)

	resp := sta.put(t, map[string]any{"portPool": "70000"})
	if resp.StatusCode != http.StatusBadRequest {
		t.Errorf("portPool=70000: expected 400, got %d", resp.StatusCode)
	}
}

func TestPutSettings_PortPool_StartGreaterThanEnd_Returns400(t *testing.T) {
	sta := newSettingsTestApp(t)

	resp := sta.put(t, map[string]any{"portPool": "51840-51831"})
	if resp.StatusCode != http.StatusBadRequest {
		t.Errorf("portPool start>end: expected 400, got %d", resp.StatusCode)
	}
}

// ── subnetPool validation ─────────────────────────────────────────────────────

func TestPutSettings_SubnetPool_Valid_Returns200(t *testing.T) {
	sta := newSettingsTestApp(t)

	resp := sta.put(t, map[string]any{"subnetPool": "10.0.0.0/8"})
	if resp.StatusCode != http.StatusOK {
		body := decodeBody(resp)
		t.Errorf("valid subnetPool: expected 200, got %d; body=%v", resp.StatusCode, body)
	}
	body := decodeBody(resp)
	if body["subnetPool"] != "10.0.0.0/8" {
		t.Errorf("subnetPool in response = %v, want '10.0.0.0/8'", body["subnetPool"])
	}
}

func TestPutSettings_SubnetPool_NotACIDR_Returns400(t *testing.T) {
	sta := newSettingsTestApp(t)

	resp := sta.put(t, map[string]any{"subnetPool": "not-a-cidr"})
	if resp.StatusCode != http.StatusBadRequest {
		t.Errorf("subnetPool=not-a-cidr: expected 400, got %d", resp.StatusCode)
	}
}

func TestPutSettings_SubnetPool_HostBitsSet_Returns400(t *testing.T) {
	// 192.168.1.5/16 has host bits set — must be rejected.
	sta := newSettingsTestApp(t)

	resp := sta.put(t, map[string]any{"subnetPool": "192.168.1.5/16"})
	if resp.StatusCode != http.StatusBadRequest {
		t.Errorf("subnetPool with host bits: expected 400, got %d", resp.StatusCode)
	}
	body := decodeBody(resp)
	errMsg, _ := body["error"].(string)
	if errMsg == "" {
		t.Error("expected non-empty error message for host-bits-set subnet")
	}
}

// ── defaultFwPolicy validation ────────────────────────────────────────────────

func TestPutSettings_DefaultFwPolicy_Drop_Returns200(t *testing.T) {
	sta := newSettingsTestApp(t)

	resp := sta.put(t, map[string]any{"defaultFwPolicy": "drop"})
	if resp.StatusCode != http.StatusOK {
		body := decodeBody(resp)
		t.Errorf("defaultFwPolicy=drop: expected 200, got %d; body=%v", resp.StatusCode, body)
	}
	body := decodeBody(resp)
	if body["defaultFwPolicy"] != "drop" {
		t.Errorf("defaultFwPolicy in response = %v, want 'drop'", body["defaultFwPolicy"])
	}
}

func TestPutSettings_DefaultFwPolicy_Accept_Returns200(t *testing.T) {
	sta := newSettingsTestApp(t)

	resp := sta.put(t, map[string]any{"defaultFwPolicy": "accept"})
	if resp.StatusCode != http.StatusOK {
		body := decodeBody(resp)
		t.Errorf("defaultFwPolicy=accept: expected 200, got %d; body=%v", resp.StatusCode, body)
	}
}

func TestPutSettings_DefaultFwPolicy_Invalid_Returns400(t *testing.T) {
	sta := newSettingsTestApp(t)

	resp := sta.put(t, map[string]any{"defaultFwPolicy": "reject"})
	if resp.StatusCode != http.StatusBadRequest {
		t.Errorf("defaultFwPolicy=reject: expected 400, got %d", resp.StatusCode)
	}
	body := decodeBody(resp)
	errMsg, _ := body["error"].(string)
	if errMsg == "" {
		t.Error("expected non-empty error message for invalid defaultFwPolicy")
	}
}

// ── Other fields pass through without 400 ────────────────────────────────────

func TestPutSettings_OtherFields_Returns200(t *testing.T) {
	sta := newSettingsTestApp(t)

	resp := sta.put(t, map[string]any{
		"dns":                        "8.8.8.8",
		"defaultPersistentKeepalive": 30,
		"routerName":                 "Test-Router",
	})
	if resp.StatusCode != http.StatusOK {
		body := decodeBody(resp)
		t.Errorf("other fields: expected 200, got %d; body=%v", resp.StatusCode, body)
	}
}

// ── 401 without token ─────────────────────────────────────────────────────────

func TestPutSettings_NoAuth_Returns401(t *testing.T) {
	sta := newSettingsTestApp(t)

	ta := &testApp{app: sta.app}
	resp := ta.do("PUT", "/api/settings", "", map[string]any{"dns": "1.1.1.1"})
	if resp.StatusCode != http.StatusUnauthorized {
		t.Errorf("no auth: expected 401, got %d", resp.StatusCode)
	}
}

func TestGetSettingsIncludesAWG31RuntimeCapability(t *testing.T) {
	t.Setenv("WG_QUICK_USERSPACE_IMPLEMENTATION", "amneziawg-go")
	sta := newSettingsTestApp(t)
	ta := &testApp{app: sta.app, adminToken: sta.token}
	resp := ta.do("GET", "/api/settings", sta.token, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status=%d body=%v", resp.StatusCode, decodeBody(resp))
	}
	body := decodeBody(resp)
	if body["awg3Supported"] != true || body["awgMaxProtocol"] != "3.1" {
		t.Fatalf("unexpected capability: %v", body)
	}
	if body["awgEngineVersion"] != "3.1.20261116" || body["awgToolsVersion"] != "3.1.20260812" {
		t.Fatalf("unexpected versions: %v", body)
	}
}

func TestMetricsSettingsAdminUpdateAndSafeResponse(t *testing.T) {
	t.Setenv("BIND_ADDR", "127.0.0.1")
	sta := newSettingsTestApp(t)
	ta := &testApp{app: sta.app, adminToken: sta.token}
	resp := ta.do("PUT", "/api/settings/metrics", sta.token, map[string]any{
		"enabled": true, "mode": "public_https", "port": sta.metricsPort, "connectedPeerThresholdSeconds": 90,
		"historyEnabled": false, "token": "do-not-return-this-token",
	})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("PUT status=%d body=%v", resp.StatusCode, decodeBody(resp))
	}
	body := decodeBody(resp)
	if body["tokenConfigured"] != true || body["canManage"] != true {
		t.Fatalf("unexpected response: %v", body)
	}
	if body["path"] != "/metrics" || body["port"] != float64(sta.metricsPort) || body["listening"] != true {
		t.Fatalf("unexpected listener response: %v", body)
	}
	if _, exists := body["token"]; exists {
		t.Fatalf("write-only token leaked in response: %v", body)
	}
	encodedJSON, err := json.Marshal(body)
	if err != nil {
		t.Fatal(err)
	}
	encoded := string(encodedJSON)
	if strings.Contains(encoded, "do-not-return-this-token") {
		t.Fatalf("plaintext token leaked in response: %s", encoded)
	}
	if got := sta.metrics.Current(); got.Port != sta.metricsPort || got.ConnectedPeerThresholdSeconds != 180 || got.HistoryEnabled {
		t.Fatalf("runtime settings were not applied: %+v", got)
	}
}

func TestMetricsSettingsNonAdminReadOnly(t *testing.T) {
	sta := newSettingsTestApp(t)
	regular, err := users.Create("viewer", "viewerpass1")
	if err != nil {
		t.Fatal(err)
	}
	_, rawToken, err := tokens.Create(regular.ID, "viewer-token")
	if err != nil {
		t.Fatal(err)
	}
	ta := &testApp{app: sta.app}
	resp := ta.do("GET", "/api/settings/metrics", rawToken, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("GET status=%d body=%v", resp.StatusCode, decodeBody(resp))
	}
	if body := decodeBody(resp); body["canManage"] != false {
		t.Fatalf("regular user received manage permission: %v", body)
	}
	resp = ta.do("PUT", "/api/settings/metrics", rawToken, map[string]any{
		"enabled": true, "port": sta.metricsPort, "connectedPeerThresholdSeconds": 60, "historyEnabled": true,
	})
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("PUT status=%d body=%v", resp.StatusCode, decodeBody(resp))
	}
}

func TestGenerateTemplateDefaultsToAWG31AndCanGenerateLegacyAWG2(t *testing.T) {
	sta := newSettingsTestApp(t)
	ta := &testApp{app: sta.app, adminToken: sta.token}
	resp := ta.do("POST", "/api/templates/generate", sta.token, map[string]any{"profile": "tls_client_hello"})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("AWG3 status=%d body=%v", resp.StatusCode, decodeBody(resp))
	}
	params, _ := decodeBody(resp)["params"].(map[string]any)
	if params["headerProtectionKey"] == nil || params["contentPaddingAddition"] == nil {
		t.Fatalf("missing AWG3 defaults: %v", params)
	}
	resp = ta.do("POST", "/api/templates/generate", sta.token, map[string]any{"protocolVersion": "2.0"})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("AWG2 status=%d body=%v", resp.StatusCode, decodeBody(resp))
	}
	params, _ = decodeBody(resp)["params"].(map[string]any)
	if _, exists := params["headerProtectionKey"]; exists {
		t.Fatalf("legacy response leaked AWG3 field: %v", params)
	}
}

func TestSettingsIgnoreRetiredClientRoutingFields(t *testing.T) {
	ta := newSettingsTestApp(t)
	for _, payload := range []map[string]any{
		{"defaultClientAllowedIPsMode": "exclude-ipset", "defaultClientAllowedIPsAliasId": "missing"},
		{"defaultClientAllowedIPsMode": 42, "defaultClientAllowedIPsAliasId": nil},
	} {
		payload["defaultClientAllowedIPs"] = "192.0.2.0/24"
		payload["routerName"] = "manual-router"
		resp := ta.put(t, payload)
		if resp.StatusCode != http.StatusOK {
			t.Fatalf("status=%d", resp.StatusCode)
		}
		var body map[string]any
		if err := json.NewDecoder(resp.Body).Decode(&body); err != nil {
			t.Fatal(err)
		}
		resp.Body.Close()
		for _, key := range []string{"defaultClientAllowedIPsMode", "defaultClientAllowedIPsAliasId"} {
			if _, exists := body[key]; exists {
				t.Fatalf("retired field returned: %s", key)
			}
			var count int
			if err := db.DB().QueryRow("SELECT count(*) FROM settings WHERE key=?", key).Scan(&count); err != nil || count != 0 {
				t.Fatalf("retired setting persisted: %s count=%d err=%v", key, count, err)
			}
		}
		s, err := settings.GetSettings()
		if err != nil {
			t.Fatal(err)
		}
		if s.RouterName != "manual-router" || s.DefaultClientAllowedIPs != "192.0.2.0/24" {
			t.Fatalf("manual update lost: %+v", s)
		}
	}
}

func TestArchitectGenerateSaveReadAndApply(t *testing.T) {
	sta := newSettingsTestApp(t)
	ta := &testApp{app: sta.app, adminToken: sta.token}
	for _, version := range []string{"2.0", "3.1"} {
		payload := map[string]any{"protocolVersion": version, "profile": "stun", "mtu": 1400, "junkLevel": 0, "useHeaderProtection": false, "useContentPadding": false, "useRandomTimings": false, "useRandomTrailers": true, "useDisableCookies": true, "saveName": "reference-" + version}
		resp := ta.do("POST", "/api/templates/generate", sta.token, payload)
		body := decodeBody(resp)
		if resp.StatusCode != http.StatusOK {
			t.Fatalf("generate: %d %v", resp.StatusCode, body)
		}
		generated := body["template"].(map[string]any)
		if generated["protocolVersion"] != version || generated["mtu"] != float64(1400) || generated["jc"] != float64(0) {
			t.Fatalf("generated fields lost: %v", generated)
		}
		// The browser saves the generated parameters through POST /api/templates.
		params := body["params"].(map[string]any)
		params["name"] = "browser-" + version
		params["protocolVersion"] = version
		params["mtu"] = body["mtu"]
		resp = ta.do("POST", "/api/templates", sta.token, params)
		body = decodeBody(resp)
		if resp.StatusCode != http.StatusOK && resp.StatusCode != http.StatusCreated {
			t.Fatalf("save template: %d %v", resp.StatusCode, body)
		}
		template := body["template"].(map[string]any)
		id := template["id"].(string)
		if template["protocolVersion"] != version || template["mtu"] != float64(1400) || template["jc"] != float64(0) {
			t.Fatalf("generated fields lost: %v", template)
		}
		for _, path := range []string{"/api/templates/" + id, "/api/templates/" + id + "/apply"} {
			method := "GET"
			key := "template"
			if strings.HasSuffix(path, "/apply") {
				method = "POST"
				key = "settings"
			}
			resp = ta.do(method, path, sta.token, nil)
			body = decodeBody(resp)
			if resp.StatusCode != http.StatusOK {
				t.Fatal(body)
			}
			value := body[key].(map[string]any)
			if value["mtu"] != float64(1400) || value["protocolVersion"] != version || value["jc"] != float64(0) {
				t.Fatalf("roundtrip lost values: %v", value)
			}
			for _, flag := range []string{"randomTrailers", "disableCookies"} {
				got, exists := value[flag]
				if (version == "3.1" && got != true) || (version == "2.0" && exists) {
					t.Errorf("AWG %s %s returned %s = %v (present: %t)", version, path, flag, got, exists)
				}
			}
		}
		resp = ta.do("PUT", "/api/templates/"+id, sta.token, map[string]any{"mtu": 1280})
		if resp.StatusCode != http.StatusOK {
			t.Fatal(decodeBody(resp))
		}
		resp.Body.Close()
		stored, err := settings.GetTemplate(id)
		if err != nil || stored.MTU != 1280 {
			t.Fatalf("MTU update lost: %v, %v", stored, err)
		}
	}
	resp := ta.do("GET", "/api/templates/generator-options", sta.token, nil)
	body := decodeBody(resp)
	if resp.StatusCode != http.StatusOK || body["version"] != "4.5.2" || len(body["clients"].([]any)) != 14 {
		t.Fatalf("catalogue missing: %v", body)
	}
}

func TestArchitectRejectsMalformedRequestsAndFiltersServerTags(t *testing.T) {
	t.Setenv("WG_QUICK_USERSPACE_IMPLEMENTATION", "amneziawg-go")
	sta := newSettingsTestApp(t)
	ta := &testApp{app: sta.app, adminToken: sta.token}
	for _, raw := range []string{`{`, `null`, `[]`, `{"mtu":575}`, `{"junkLevel":-1}`, `{"useTagR":"false"}`, `{"protocolVersion":"3.0"}`, `{"profile":"missing"}`} {
		req, err := http.NewRequest("POST", "http://localhost/api/templates/generate", strings.NewReader(raw))
		if err != nil {
			t.Fatal(err)
		}
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Authorization", "Bearer "+sta.token)
		resp, err := sta.app.Test(req)
		if err != nil {
			t.Fatal(err)
		}
		if resp.StatusCode != http.StatusBadRequest {
			t.Fatalf("accepted %q: %d %v", raw, resp.StatusCode, decodeBody(resp))
		}
		resp.Body.Close()
	}
	resp := ta.do("POST", "/api/templates/generate", sta.token, map[string]any{"clientId": "awg-kmod", "useTagC": true})
	body := decodeBody(resp)
	if resp.StatusCode != http.StatusOK {
		t.Fatal(body)
	}
	params := body["params"].(map[string]any)
	if strings.Contains(params["i1"].(string), "<c>") || body["options"].(map[string]any)["useTagC"] != false {
		t.Fatal("unsupported server counter emitted")
	}
}

func TestMetricsHistoryCleanup(t *testing.T) {
	for _, mode := range []string{"disable", "startup", "retry"} {
		t.Run(mode, func(t *testing.T) {
			sta := newSettingsTestApp(t)
			ta := &testApp{app: sta.app}
			database := db.MetricsDB()
			path := filepath.Join(sta.dataDir, "metrics.db")
			if _, err := database.Exec(`WITH RECURSIVE sample(i) AS (
				VALUES(1) UNION ALL SELECT i+1 FROM sample WHERE i<5000
			) INSERT INTO metrics_history SELECT i, 'sample-' || i, 1.25 FROM sample`); err != nil {
				t.Fatal(err)
			}
			if _, err := database.Exec(`PRAGMA wal_checkpoint(TRUNCATE)`); err != nil {
				t.Fatal(err)
			}
			before, err := os.Stat(path)
			if err != nil {
				t.Fatal(err)
			}
			save := func(enabled bool, status int) {
				t.Helper()
				resp := ta.do("PUT", "/api/settings/metrics", sta.token, map[string]any{
					"port": sta.metricsPort, "historyEnabled": enabled,
				})
				body := decodeBody(resp)
				if resp.StatusCode != status {
					t.Fatalf("status=%d, want %d: %v", resp.StatusCode, status, body)
				}
				if status == http.StatusInternalServerError && body["error"] != prometheusmetrics.ErrHistoryCleanup.Error() {
					t.Fatalf("unexpected cleanup failure response: %v", body)
				}
			}
			switch mode {
			case "startup":
				if _, err := db.DB().Exec(`UPDATE settings SET value='false' WHERE key='prometheus_metrics_history_enabled'`); err != nil {
					t.Fatal(err)
				}
				reloaded, err := prometheusmetrics.NewManager(db.DB(), prometheusmetrics.Config{HistoryEnabled: true})
				if err != nil || reloaded.Current().HistoryEnabled {
					t.Fatalf("failed to load disabled history: %v", err)
				}
			case "retry":
				if _, err := database.Exec(`ALTER TABLE metrics_history RENAME TO unavailable_history`); err != nil {
					t.Fatal(err)
				}
				save(false, http.StatusInternalServerError)
				if sta.metrics.Current().HistoryEnabled {
					t.Fatal("history remained enabled after cleanup failure")
				}
				save(true, http.StatusInternalServerError)
				if _, err := database.Exec(`ALTER TABLE unavailable_history RENAME TO metrics_history`); err != nil {
					t.Fatal(err)
				}
				save(false, http.StatusOK)
			default:
				save(false, http.StatusOK)
				save(false, http.StatusOK)
			}
			var count int
			if err := database.QueryRow(`SELECT count(*) FROM metrics_history`).Scan(&count); err != nil || count != 0 {
				t.Fatalf("history count=%d, err=%v", count, err)
			}
			after, err := os.Stat(path)
			if err != nil {
				t.Fatal(err)
			}
			if after.Size() >= before.Size()/2 {
				t.Fatalf("metrics database shrank from %d to %d bytes", before.Size(), after.Size())
			}
			wal, err := os.Stat(path + "-wal")
			if (err == nil && wal.Size() != 0) || (err != nil && !os.IsNotExist(err)) {
				t.Fatalf("expected an empty or absent WAL: %v, %v", wal, err)
			}
			if mode != "startup" {
				save(true, http.StatusOK)
			}
		})
	}
}

func TestMetricsRetentionSettings(t *testing.T) {
	for _, previous := range []string{"30d", "forever"} {
		t.Run(previous, func(t *testing.T) {
			sta := newSettingsTestApp(t)
			ta := &testApp{app: sta.app}
			save := func(retention string, status int, want string) {
				t.Helper()
				payload := map[string]any{"port": sta.metricsPort, "historyEnabled": true}
				if retention != "" {
					payload["historyRetention"] = retention
				}
				resp := ta.do("PUT", "/api/settings/metrics", sta.token, payload)
				body := decodeBody(resp)
				if resp.StatusCode != status || (status == http.StatusOK && body["historyRetention"] != want) {
					t.Fatalf("status=%d body=%v", resp.StatusCode, body)
				}
			}
			save("", http.StatusOK, "30d")
			save("bad", http.StatusBadRequest, "")
			save(previous, http.StatusOK, previous)
			save("", http.StatusOK, previous)
			database := db.MetricsDB()
			if _, err := database.Exec(`WITH RECURSIVE sample(i) AS (
				VALUES(1) UNION ALL SELECT i+1 FROM sample WHERE i < 5000
			) INSERT INTO metrics_history SELECT i, 'expired-' || i, 1 FROM sample`); err != nil {
				t.Fatal(err)
			}
			if _, err := database.Exec(`INSERT INTO metrics_history VALUES (?, 'recent', 1)`, time.Now().Unix()); err != nil {
				t.Fatal(err)
			}
			if _, err := database.Exec(`PRAGMA wal_checkpoint(TRUNCATE)`); err != nil {
				t.Fatal(err)
			}
			path := filepath.Join(sta.dataDir, "metrics.db")
			before, err := os.Stat(path)
			if err != nil {
				t.Fatal(err)
			}
			if previous == "forever" {
				save("forever", http.StatusOK, "forever")
				if _, err := database.Exec(`ALTER TABLE metrics_history RENAME TO unavailable_history`); err != nil {
					t.Fatal(err)
				}
				save("1h", http.StatusInternalServerError, "")
				if _, err := database.Exec(`ALTER TABLE unavailable_history RENAME TO metrics_history`); err != nil {
					t.Fatal(err)
				}
				// Reload runs the recorded pending compaction.
				reloaded, err := prometheusmetrics.NewManager(db.DB(), prometheusmetrics.Config{HistoryEnabled: true})
				if err != nil || reloaded.Current().HistoryRetention != "1h" {
					t.Fatalf("retention failed to reload: %v", err)
				}
			} else {
				save("1h", http.StatusOK, "1h")
			}
			var count int
			var key string
			if err := database.QueryRow(`SELECT count(*), min(key) FROM metrics_history`).Scan(&count, &key); err != nil || count != 1 || key != "recent" {
				t.Fatalf("remaining rows=%d key=%q err=%v", count, key, err)
			}
			after, err := os.Stat(path)
			if err != nil || after.Size() >= before.Size()/2 {
				t.Fatalf("database did not shrink: %v, %v", after, err)
			}
			wal, err := os.Stat(path + "-wal")
			if (err == nil && wal.Size() != 0) || (err != nil && !os.IsNotExist(err)) {
				t.Fatalf("expected empty WAL: %v, %v", wal, err)
			}
		})
	}
}

func TestDomainAliasDNSSettings(t *testing.T) {
	sta := newSettingsTestApp(t)
	resolver := dnsalias.New(nil, nil)
	dnsalias.SetInstance(resolver)
	t.Cleanup(func() { dnsalias.SetInstance(nil) })
	RegisterDomainAliasDNSSettings(sta.app.Group("/api"))
	ta := &testApp{app: sta.app, adminToken: sta.token}
	const path = "/api/settings/domain-alias-dns"

	check := func(method, token string, payload any, code int) (result struct {
		dnsalias.UpstreamStatus
		CanManage bool `json:"canManage"`
	}) {
		t.Helper()
		resp := ta.do(method, path, token, payload)
		defer resp.Body.Close()
		if resp.StatusCode != code {
			t.Fatalf("%s status = %d, want %d: %v", method, resp.StatusCode, code, decodeBody(resp))
		}
		if code == http.StatusOK {
			if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
				t.Fatal(err)
			}
		}
		return result
	}

	check("GET", "", nil, http.StatusUnauthorized)
	system := check("GET", sta.token, nil, http.StatusOK)
	if system.Mode != "system" || system.Servers == nil || len(system.Servers) != 0 || len(system.EffectiveServers) == 0 || !system.CanManage {
		t.Fatalf("unexpected default settings: %+v", system)
	}

	custom := dnsalias.UpstreamConfig{Mode: "custom", Servers: []string{"192.0.2.53", "2001:db8::53"}}
	viewer, err := users.Create("viewer", "viewerpass1")
	if err != nil {
		t.Fatal(err)
	}
	_, viewerToken, err := tokens.Create(viewer.ID, "viewer-token")
	if err != nil {
		t.Fatal(err)
	}
	if check("GET", viewerToken, nil, http.StatusOK).CanManage {
		t.Fatal("regular user received manage permission")
	}
	check("PUT", viewerToken, custom, http.StatusForbidden)

	updated := check("PUT", sta.token, custom, http.StatusOK)
	if updated.Mode != "custom" || !slices.Equal(updated.Servers, custom.Servers) ||
		!slices.Equal(updated.EffectiveServers, []string{"192.0.2.53:53", "[2001:db8::53]:53"}) {
		t.Fatalf("unexpected custom settings: %+v", updated)
	}
	for _, invalid := range []dnsalias.UpstreamConfig{
		{Mode: "invalid"},
		{Mode: "system", Servers: []string{"192.0.2.53"}},
		{Mode: "custom"},
		{Mode: "custom", Servers: []string{"resolver.example"}},
		{Mode: "custom", Servers: []string{"192.0.2.53:5353"}},
		{Mode: "custom", Servers: []string{"192.0.2.53", "::ffff:192.0.2.53"}},
		{Mode: "custom", Servers: []string{"192.0.2.1", "192.0.2.2", "192.0.2.3", "192.0.2.4"}},
	} {
		check("PUT", sta.token, invalid, http.StatusBadRequest)
	}

	// A generic Settings write must not alter a live or persisted DNS choice.
	resp := sta.put(t, map[string]any{"domainAliasDNS": "192.0.2.54"})
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("generic settings update status = %d", resp.StatusCode)
	}
	restarted := dnsalias.New(nil, nil)
	if err := restarted.LoadUpstreams(db.DB()); err != nil {
		t.Fatal(err)
	}
	if got := restarted.Upstreams(); got.Mode != "custom" || !slices.Equal(got.Servers, custom.Servers) {
		t.Fatalf("unexpected restored settings: %+v", got)
	}
	reset := check("PUT", sta.token, dnsalias.UpstreamConfig{Mode: "system"}, http.StatusOK)
	if reset.Mode != "system" || !slices.Equal(reset.EffectiveServers, system.EffectiveServers) {
		t.Fatalf("unexpected reset settings: %+v", reset)
	}
}

func TestDomainAliasDNSRemoteProxy(t *testing.T) {
	ta := sessionApp(t)
	b := browser(ta.app)
	b.login(t, "alice", "alicepass1")

	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer remote-token" || r.Header.Get("Cookie") != "" {
			t.Error("remote identity or cookie isolation failed")
		}
		if r.URL.Path != "/api/settings/domain-alias-dns" {
			t.Errorf("unexpected path: %s", r.URL.Path)
		}
		w.Header().Set("Content-Type", "application/json")
		if r.Method == "GET" {
			w.Write([]byte(`{"mode":"system","servers":[],"effectiveServers":["192.0.2.53:53"],"canManage":true}`))
			return
		}
		var cfg dnsalias.UpstreamConfig
		if err := json.NewDecoder(r.Body).Decode(&cfg); r.Method != "PUT" || err != nil ||
			cfg.Mode != "custom" || !slices.Equal(cfg.Servers, []string{"192.0.2.54"}) {
			t.Errorf("unexpected write: %s %+v (%v)", r.Method, cfg, err)
		}
		w.Write([]byte(`{"mode":"custom","servers":["192.0.2.54"],"effectiveServers":["192.0.2.54:53"],"canManage":true}`))
	}))
	t.Cleanup(upstream.Close)
	previous := proxyClient
	proxyClient = upstream.Client()
	t.Cleanup(func() { proxyClient = previous })
	remote, err := remotes.Add("Remote", upstream.URL, "remote-token", false)
	if err != nil {
		t.Fatal(err)
	}
	RegisterRemotes(ta.app.Group("/api", AuthMiddleware))
	path := "/api/remotes/" + remote.ID + "/proxy/settings/domain-alias-dns"
	_, initial := b.request(t, "GET", path, nil, http.StatusOK)
	if initial["mode"] != "system" {
		t.Fatalf("unexpected remote defaults: %v", initial)
	}
	_, updated := b.request(t, "PUT", path, map[string]any{
		"mode": "custom", "servers": []string{"192.0.2.54"},
	}, http.StatusOK)
	if updated["mode"] != "custom" {
		t.Fatalf("unexpected remote update: %v", updated)
	}
}

func TestDefaultScalarKeepaliveCanBeDisabled(t *testing.T) {
	sta := newSettingsTestApp(t)
	ta := &testApp{app: sta.app, adminToken: sta.token}
	for _, value := range []any{-1, 65536, 1.5, nil, "25"} {
		resp := sta.put(t, map[string]any{"defaultPersistentKeepalive": value})
		if resp.StatusCode != http.StatusBadRequest {
			t.Fatalf("accepted invalid default %v, status: %d", value, resp.StatusCode)
		}
		resp.Body.Close()
	}
	resp := sta.put(t, map[string]any{"defaultPersistentKeepalive": 0})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("disable status: %d", resp.StatusCode)
	}
	resp.Body.Close()
	db.Close()
	if err := db.Init(sta.dataDir); err != nil {
		t.Fatal(err)
	}
	resp = ta.do("GET", "/api/settings", sta.token, nil)
	if got := decodeBody(resp)["defaultPersistentKeepalive"]; got != float64(0) {
		t.Fatalf("reopened database default: %v", got)
	}
}
