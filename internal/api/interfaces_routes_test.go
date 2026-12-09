package api

import (
	"encoding/json"
	"io"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/gofiber/fiber/v3"
)

func TestInterfaceImportRoutesExcludeLegacyBackupImporter(t *testing.T) {
	app := fiber.New()
	RegisterInterfaces(app.Group("/api"))

	for _, routes := range app.Stack() {
		for _, route := range routes {
			if route.Method == fiber.MethodPost && route.Path == "/api/tunnel-interfaces/import-backup" {
				t.Fatal("legacy import route is still registered")
			}
		}
	}

	legacyReq := httptest.NewRequest("POST", "/api/tunnel-interfaces/import-backup", nil)
	legacyResp, err := app.Test(legacyReq)
	if err != nil {
		t.Fatalf("legacy route request: %v", err)
	}
	if legacyResp.StatusCode != fiber.StatusMethodNotAllowed {
		t.Fatalf("legacy import route status = %d, want %d", legacyResp.StatusCode, fiber.StatusMethodNotAllowed)
	}

	nativeReq := httptest.NewRequest("POST", "/api/tunnel-interfaces/import-interface", nil)
	nativeReq.Header.Set("Content-Type", "application/json")
	nativeResp, err := app.Test(nativeReq)
	if err != nil {
		t.Fatalf("native route request: %v", err)
	}
	if nativeResp.StatusCode != fiber.StatusBadRequest {
		t.Fatalf("native import route status = %d, want %d", nativeResp.StatusCode, fiber.StatusBadRequest)
	}
}

func TestDirectEgressPayloadValidation(t *testing.T) {
	app := fiber.New()
	RegisterInterfaces(app.Group("/api"))
	tests := []struct {
		method, path, body string
	}{
		{"POST", "/api/tunnel-interfaces", `{"directEgressIPv4":true}`},
		{"POST", "/api/tunnel-interfaces", `{"strictEgress":"true"}`},
		{"PATCH", "/api/tunnel-interfaces/wg11", `{"directEgressIPv4":false}`},
		{"PATCH", "/api/tunnel-interfaces/wg11", `{"strictEgress":null}`},
	}
	for _, tc := range tests {
		req := httptest.NewRequest(tc.method, tc.path, strings.NewReader(tc.body))
		req.Header.Set("Content-Type", "application/json")
		resp, err := app.Test(req)
		if err != nil {
			t.Fatal(err)
		}
		resp.Body.Close()
		if resp.StatusCode != fiber.StatusBadRequest {
			t.Errorf("%s %s: got %d", tc.method, tc.body, resp.StatusCode)
		}
	}
}

func TestDirectEgressInterfacePOSTAndPATCH(t *testing.T) {
	dir := t.TempDir()
	commands := map[string]string{
		"ip": `case "$*" in
"-j -4 route show table main default") echo '[{"dev":"net0"}]' ;;
"-j -4 route get 1.1.1.1") echo '[{"dev":"net0","prefsrc":"192.0.2.1"}]' ;;
"-j -6 route show table main default") echo '[]' ;;
"-j -4 address show dev net0") echo '[{"addr_info":[{"local":"192.0.2.1"},{"local":"192.0.2.2"},{"local":"192.0.2.3"}]}]' ;;
*) exit 1 ;;
esac`,
		"wg": "echo AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
	}
	for name, script := range commands {
		if err := os.WriteFile(filepath.Join(dir, name), []byte("#!/bin/sh\n"+script+"\n"), 0700); err != nil {
			t.Fatal(err)
		}
	}
	t.Setenv("PATH", dir+string(os.PathListSeparator)+os.Getenv("PATH"))
	app := fiber.New()
	RegisterInterfaces(app.Group("/api"))
	request := func(method, path, body string, status int) map[string]any {
		t.Helper()
		req := httptest.NewRequest(method, "/api/tunnel-interfaces"+path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		resp, err := app.Test(req)
		if err != nil {
			t.Fatal(err)
		}
		defer resp.Body.Close()
		data, err := io.ReadAll(resp.Body)
		if err != nil || resp.StatusCode != status {
			t.Fatalf("%s %s: got status %d, want %d, body %s, error %v", method, path, resp.StatusCode, status, data, err)
		}
		var payload map[string]any
		if status != fiber.StatusBadRequest {
			if err := json.Unmarshal(data, &payload); err != nil {
				t.Fatal(err)
			}
		}
		return payload
	}
	created := request("POST", "", `{"protocol":"wireguard-1.0","address":"10.88.44.1/24","directEgressIPv4":"192.0.2.2","strictEgress":true}`, fiber.StatusCreated)
	id := created["id"].(string)
	t.Cleanup(func() { _ = mgr().DeleteInterface(id) })
	path := "/" + id
	check := func(body map[string]any, address string, strict bool) {
		t.Helper()
		if body["directEgressIPv4"] != address || body["strictEgress"] != strict {
			t.Fatalf("unexpected egress fields: %v, %v", body["directEgressIPv4"], body["strictEgress"])
		}
		if status, ok := body["directEgressStatus"].(map[string]any); !ok || status["state"] != "inactive" {
			t.Fatalf("expected inactive status, got %v", body["directEgressStatus"])
		}
	}
	check(created, "192.0.2.2", true)
	check(request("PATCH", path, `{"directEgressIPv4":"192.0.2.3"}`, 200), "192.0.2.3", true)
	request("PATCH", path, `{"directEgressIPv4":"192.0.2.1"}`, 400)
	request("PATCH", path, `{"directEgressIPv4":"192.0.2.99"}`, 400)
	request("PATCH", path, `{"directEgressIPv4":null}`, 400)
	check(request("GET", path, "", 200), "192.0.2.3", true)
	check(request("PATCH", path, `{"directEgressIPv4":null,"strictEgress":false}`, 200), "", false)
}
