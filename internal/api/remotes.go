// remotes.go — HTTP handlers for remote Cascade server management.
//
// Routes:
//
//	GET    /api/remotes              — list registered remote servers
//	POST   /api/remotes              — add remote (login→token→logout)
//	PATCH  /api/remotes/:id          — update connection settings
//	DELETE /api/remotes/:id          — remove remote
//	POST   /api/remotes/:id/test     — test connectivity (ping)
//	ALL    /api/remotes/:id/proxy/*  — proxy request to remote server
package api

import (
	"crypto/tls"
	"database/sql"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"

	"github.com/alexnikon/cascade/internal/remoteclient"
	"github.com/alexnikon/cascade/internal/remotes"
)

// proxyClient is a shared HTTP client for proxy requests.
// HTTP/2 is explicitly disabled: concurrent requests through a shared HTTP/2
// ClientConn trigger a panic in Go's hpack encoder (id <= evictCount race),
// crashing the process and interrupting active requests. HTTP/1.1 uses a
// separate connection per request, avoiding the shared mutable state.
// Timeout is 5 s to prevent goroutine pile-up when the remote is unreachable.
var proxyClient = &http.Client{
	Timeout: 5 * time.Second,
	Transport: &http.Transport{
		// Disable HTTP/2 upgrade — forces HTTP/1.1 for all proxy connections.
		TLSNextProto: make(map[string]func(string, *tls.Conn) http.RoundTripper),
		// SSRF guard: re-check the resolved IP at dial time so a proxied request
		// cannot reach an internal address via DNS rebinding.
		DialContext: remoteclient.SafeDialContext,
	},
	// Redirects are allowed: SafeDialContext (via Dialer.Control) re-checks the
	// resolved IP on every new connection, including redirect destinations, so an
	// internal address in a Location header is still blocked.
}

var proxyClientInsecure = &http.Client{
	Timeout: 5 * time.Second,
	Transport: &http.Transport{
		TLSNextProto:    make(map[string]func(string, *tls.Conn) http.RoundTripper),
		DialContext:     remoteclient.SafeDialContext,
		TLSClientConfig: &tls.Config{InsecureSkipVerify: true}, //nolint:gosec
	},
}

// speedtestProxyClient is used for /speedtest/client proxy calls which can take
// up to 30 s (test duration) + overhead. The standard 5 s proxyClient would
// cancel the request before the iperf3 run completes.
var speedtestProxyClient = &http.Client{
	Timeout: 120 * time.Second,
	Transport: &http.Transport{
		TLSNextProto: make(map[string]func(string, *tls.Conn) http.RoundTripper),
		DialContext:  remoteclient.SafeDialContext,
	},
}

var speedtestProxyClientInsecure = &http.Client{
	Timeout: 120 * time.Second,
	Transport: &http.Transport{
		TLSNextProto:    make(map[string]func(string, *tls.Conn) http.RoundTripper),
		DialContext:     remoteclient.SafeDialContext,
		TLSClientConfig: &tls.Config{InsecureSkipVerify: true}, //nolint:gosec
	},
}

// RegisterRemotes registers all /api/remotes/* routes.
func RegisterRemotes(api fiber.Router) {
	g := api.Group("/remotes")
	g.Get("/", listRemotes)
	g.Post("/", addRemote)
	g.Patch("/:id", updateRemote(remoteclient.VerifyToken))
	g.Delete("/:id", deleteRemote)
	g.Post("/:id/test", testRemote)
	g.All("/:id/proxy/*", proxyRemote)
}

// GET /api/remotes
func listRemotes(c *fiber.Ctx) error {
	list, err := remotes.List()
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, err.Error())
	}
	return c.JSON(fiber.Map{"remotes": list, "canEdit": callerIsAdmin(c)})
}

// POST /api/remotes
// Body: { name, url, username, password, totpCode? } — login mode, OR
//
//	{ name, url, token }                          — explicit-token mode.
//
// Login mode: connects to the remote, obtains an API token, stores it.
// If the remote has 2FA enabled and totpCode is omitted, responds with
// 422 { totp_required: true } so the client can ask for the TOTP code
// and retry with it included.
//
// Explicit-token mode (token field set): validates the supplied token
// against the remote (Ping) and stores it directly — no login is performed.
func addRemote(c *fiber.Ctx) error {
	var body struct {
		Name          string `json:"name"`
		URL           string `json:"url"`
		Username      string `json:"username"`
		Password      string `json:"password"`
		TOTPCode      string `json:"totpCode"`      // optional — only needed when remote has 2FA
		Token         string `json:"token"`         // optional — when set, skip login and use this token directly
		SkipTLSVerify bool   `json:"skipTlsVerify"` // optional — skip TLS cert verification (self-signed)
	}
	if err := c.BodyParser(&body); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "invalid JSON body")
	}
	if body.Name == "" || body.URL == "" {
		return fiber.NewError(fiber.StatusBadRequest, "name and url are required")
	}

	// Validate URL — must be http/https and resolve only to public addresses
	// (SSRF guard; see remoteclient/ssrf.go).
	if err := remoteclient.ValidateRemoteURL(body.URL); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, err.Error())
	}

	var token string
	if body.Token != "" {
		// ── Explicit-token mode ──────────────────────────────────────────────
		// The user supplied an API token directly. Validate it against the remote
		// before storing so a typo or revoked token is caught immediately.
		if err := remoteclient.Ping(body.URL, body.Token, body.SkipTLSVerify); err != nil {
			return fiber.NewError(fiber.StatusBadGateway, fmt.Sprintf("token validation failed: %s", err.Error()))
		}
		token = body.Token
	} else {
		// ── Login mode ───────────────────────────────────────────────────────
		if body.Username == "" || body.Password == "" {
			return fiber.NewError(fiber.StatusBadRequest, "username and password are required")
		}
		// Login → (TOTP verify) → create token → logout on remote.
		t, err := remoteclient.ObtainToken(body.URL, body.Username, body.Password, body.TOTPCode, body.SkipTLSVerify)
		if errors.Is(err, remoteclient.ErrTOTPRequired) {
			// Remote has 2FA — tell the client to ask for the TOTP code.
			return c.Status(fiber.StatusUnprocessableEntity).JSON(fiber.Map{"totp_required": true})
		}
		if err != nil {
			return fiber.NewError(fiber.StatusBadGateway, fmt.Sprintf("could not obtain token from remote: %s", err.Error()))
		}
		token = t
	}

	remote, err := remotes.Add(body.Name, body.URL, token, body.SkipTLSVerify)
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, err.Error())
	}
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"remote": remote})
}

// updateRemote verifies connection changes before saving the remote.
func updateRemote(verifyToken func(string, string, bool) error) fiber.Handler {
	return func(c *fiber.Ctx) error {
		if !callerIsAdmin(c) {
			return fiber.NewError(fiber.StatusForbidden, "admin only")
		}
		var body struct {
			Name              *string `json:"name"`
			URL               string  `json:"url"`
			Token             string  `json:"token"`
			ConfirmTokenReuse bool    `json:"confirmTokenReuse"`
		}
		if err := c.BodyParser(&body); err != nil {
			return fiber.NewError(fiber.StatusBadRequest, "invalid JSON body")
		}
		r, err := remotes.Get(c.Params("id"))
		if errors.Is(err, sql.ErrNoRows) {
			return fiber.NewError(fiber.StatusNotFound, "remote not found")
		}
		if err != nil {
			return fiber.NewError(fiber.StatusInternalServerError, "could not load remote")
		}

		name := r.Name
		if body.Name != nil {
			name = strings.TrimSpace(*body.Name)
			if name == "" {
				return fiber.NewError(fiber.StatusBadRequest, "name is required")
			}
		}

		baseURL := strings.TrimSpace(body.URL)
		if baseURL != r.URL {
			baseURL = strings.TrimRight(baseURL, "/")
		}
		replacementToken := strings.TrimSpace(body.Token)
		token := replacementToken
		if token == "" {
			token = r.Token
		}
		connectionChanged := token != r.Token || baseURL != r.URL
		if connectionChanged {
			target, err := url.Parse(baseURL)
			if err != nil || target.User != nil || target.ForceQuery || target.RawQuery != "" || strings.Contains(baseURL, "#") {
				return fiber.NewError(fiber.StatusBadRequest, "enter a base URL without credentials, query, or fragment")
			}
			if err := remoteclient.ValidateRemoteURL(baseURL); err != nil {
				return fiber.NewError(fiber.StatusBadRequest, err.Error())
			}
			if baseURL != r.URL && replacementToken == "" && !body.ConfirmTokenReuse {
				old, err := url.Parse(r.URL)
				if err != nil || !sameRemoteOrigin(old, target) {
					return fiber.NewError(fiber.StatusBadRequest, "confirm sending the saved token to the new address")
				}
			}
			if err := verifyToken(baseURL, token, r.SkipTLSVerify); err != nil {
				return fiber.NewError(fiber.StatusBadGateway, "remote API verification failed: "+err.Error())
			}
		}
		if name != r.Name || connectionChanged {
			updated, err := remotes.Update(r, name, baseURL, token)
			if err != nil {
				return fiber.NewError(fiber.StatusInternalServerError, "could not update remote")
			}
			if !updated {
				return fiber.NewError(fiber.StatusConflict, "remote changed while saving; reopen Edit and try again")
			}
		}
		r.Name = name
		r.URL = baseURL
		r.Token = ""
		return c.JSON(fiber.Map{"remote": r})
	}
}

func sameRemoteOrigin(a, b *url.URL) bool {
	port := func(u *url.URL) string {
		if p := u.Port(); p != "" {
			return p
		}
		if u.Scheme == "https" {
			return "443"
		}
		return "80"
	}
	return a.Scheme == b.Scheme && strings.EqualFold(a.Hostname(), b.Hostname()) && port(a) == port(b)
}

// DELETE /api/remotes/:id
func deleteRemote(c *fiber.Ctx) error {
	if err := remotes.Delete(c.Params("id")); err != nil {
		return fiber.NewError(fiber.StatusNotFound, err.Error())
	}
	return c.SendStatus(fiber.StatusNoContent)
}

// POST /api/remotes/:id/test
// Returns { ok: true, version: "..." } or error.
func testRemote(c *fiber.Ctx) error {
	r, err := remotes.Get(c.Params("id"))
	if err != nil {
		return fiber.NewError(fiber.StatusNotFound, err.Error())
	}
	if err := remoteclient.Ping(r.URL, r.Token, r.SkipTLSVerify); err != nil {
		return fiber.NewError(fiber.StatusBadGateway, err.Error())
	}
	return c.JSON(fiber.Map{"ok": true})
}

// ALL /api/remotes/:id/proxy/*
// Forwards the request to the remote server with its stored Bearer token.
// The browser never sees the token — it only communicates with this server.
func proxyRemote(c *fiber.Ctx) error {
	r, err := remotes.Get(c.Params("id"))
	if err != nil {
		return fiber.NewError(fiber.StatusNotFound, "remote not found")
	}

	// Build target URL: remote base + /api/ + everything after /proxy
	// The local api.js strips the /api prefix from paths (e.g. "/tunnel-interfaces"),
	// so we must re-add /api/ when forwarding to the remote server.
	subPath := c.Params("*")
	if subPath == "" {
		subPath = "/"
	}
	if !strings.HasPrefix(subPath, "/") {
		subPath = "/" + subPath
	}
	targetURL := strings.TrimRight(r.URL, "/") + "/api" + subPath
	if qs := string(c.Request().URI().QueryString()); qs != "" {
		targetURL += "?" + qs
	}

	// Create outgoing request.
	req, err := http.NewRequest(c.Method(), targetURL, strings.NewReader(string(c.Body())))
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "proxy build request: "+err.Error())
	}

	// Forward relevant headers (Content-Type, Accept, etc.) but inject our token.
	for k, vals := range c.GetReqHeaders() {
		lower := strings.ToLower(k)
		if lower == "authorization" || lower == "cookie" || lower == "host" {
			continue // don't forward auth/session headers from the browser
		}
		for _, v := range vals {
			req.Header.Add(k, v)
		}
	}
	req.Header.Set("Authorization", "Bearer "+r.Token)

	// Use a longer timeout for speedtest/client — iperf3 runs can take up to 30 s.
	// Use insecure clients for remotes with self-signed certificates.
	var client *http.Client
	switch {
	case strings.HasSuffix(subPath, "/speedtest/client") && r.SkipTLSVerify:
		client = speedtestProxyClientInsecure
	case strings.HasSuffix(subPath, "/speedtest/client"):
		client = speedtestProxyClient
	case r.SkipTLSVerify:
		client = proxyClientInsecure
	default:
		client = proxyClient
	}
	resp, err := client.Do(req)
	if err != nil {
		log.Printf("[proxy] %s %s → remote error: %v", c.Method(), targetURL, err)
		return fiber.NewError(fiber.StatusBadGateway, "proxy request failed: "+err.Error())
	}
	defer resp.Body.Close()

	// Copy response status + safe headers + body.
	// IMPORTANT: never forward Set-Cookie from the remote — it would overwrite
	// the browser's local session cookie, causing immediate auth loss on the
	// local server. Also skip hop-by-hop headers that must not be forwarded.
	skipHeaders := map[string]bool{
		"Set-Cookie":                true,
		"X-Cascade-Session-Expired": true,
		"Connection":                true,
		"Transfer-Encoding":         true,
		"Upgrade":                   true,
		"Proxy-Authenticate":        true,
		"Proxy-Authorization":       true,
		"Te":                        true,
		"Trailer":                   true,
	}
	c.Status(resp.StatusCode)
	for k, vals := range resp.Header {
		if skipHeaders[k] {
			continue
		}
		for _, v := range vals {
			c.Set(k, v)
		}
	}
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		log.Printf("[proxy] %s %s → read error (status %d): %v", c.Method(), targetURL, resp.StatusCode, err)
		return fiber.NewError(fiber.StatusBadGateway, "proxy read response: "+err.Error())
	}
	// Log non-2xx responses from the remote for diagnostics.
	if resp.StatusCode >= 400 {
		log.Printf("[proxy] %s %s → remote status %d", c.Method(), targetURL, resp.StatusCode)
	}
	return c.Send(body)
}
