// Package remoteclient provides an HTTP client for interacting with a remote
// Cascade server.
//
// ObtainToken performs the full login → (TOTP verify) → create-token → logout
// flow against the remote server and returns the raw API token (ws_...) to be
// stored locally. The password is never persisted — only the resulting token is
// saved.
package remoteclient

import (
	"bytes"
	"crypto/tls"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/url"
	"strings"
	"time"
)

// ErrTOTPRequired is returned by ObtainToken when the remote server requires
// a TOTP code but none was provided. The caller should ask the user for the
// code and retry with it.
var ErrTOTPRequired = errors.New("totp_required")

// httpClient is shared across all calls with a reasonable timeout.
// Its transport uses SafeDialContext so every connection to a remote re-checks
// the resolved IP at dial time — protecting Ping/ObtainToken against SSRF via
// DNS rebinding (see ssrf.go).
var httpClient = &http.Client{
	Timeout: 15 * time.Second,
	Transport: &http.Transport{
		DialContext: SafeDialContext,
	},
	// Never follow redirects from a remote server. A redirect to an internal
	// address would bypass the SSRF guard on the original request.
	CheckRedirect: func(*http.Request, []*http.Request) error {
		return http.ErrUseLastResponse
	},
}

// clientFor returns httpClient, or a one-off client with TLS verification
// disabled when skipTLS is true (for remotes with self-signed certificates).
func clientFor(skipTLS bool) *http.Client {
	if !skipTLS {
		return httpClient
	}
	return &http.Client{
		Timeout: 15 * time.Second,
		Transport: &http.Transport{
			DialContext:     SafeDialContext,
			TLSClientConfig: &tls.Config{InsecureSkipVerify: true}, //nolint:gosec
		},
		CheckRedirect: func(*http.Request, []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
}

// ObtainToken authenticates against a remote Cascade server using username and
// password (and optionally a TOTP code), creates an API token, logs out, and
// returns the raw token string.
//
// If the remote has 2FA enabled and totpCode is empty, ErrTOTPRequired is
// returned so the caller can prompt the user. Retrying with the code completes
// the flow.
func ObtainToken(baseURL, username, password, totpCode string, skipTLS bool) (string, error) {
	// Each login flow owns its cookies, including the rotated TOTP credential.
	client := *clientFor(skipTLS)
	jar, err := cookiejar.New(nil)
	if err != nil {
		return "", err
	}
	client.Jar = jar
	c := &client
	base := strings.TrimRight(baseURL, "/")

	// ── Step 1: Login ──────────────────────────────────────────────────────
	loginBody, _ := json.Marshal(map[string]string{
		"username": username,
		"password": password,
	})
	loginResp, err := c.Post(base+"/api/session", "application/json", bytes.NewReader(loginBody))
	if err != nil {
		return "", fmt.Errorf("login request: %w", err)
	}
	defer loginResp.Body.Close()

	if loginResp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(loginResp.Body)
		return "", fmt.Errorf("login failed (%d): %s", loginResp.StatusCode, strings.TrimSpace(string(body)))
	}

	var loginData map[string]any
	if err := json.NewDecoder(loginResp.Body).Decode(&loginData); err != nil {
		return "", fmt.Errorf("parse login response: %w", err)
	}

	// Require a usable login credential, supporting current and older servers.
	loginURL, _ := url.Parse(base + "/api/session")
	hasCredential := false
	for _, ck := range jar.Cookies(loginURL) {
		switch ck.Name {
		case "session_id", "session_id_https", "login_challenge", "login_challenge_https":
			hasCredential = ck.Value != "" || hasCredential
		}
	}
	if !hasCredential {
		return "", fmt.Errorf("no session_id or login challenge cookie in login response")
	}
	// Clean up the temporary browser sign-in even if token creation fails.
	defer func() {
		logoutReq, _ := http.NewRequest(http.MethodDelete, base+"/api/session", nil)
		if response, err := c.Do(logoutReq); err == nil {
			response.Body.Close()
		}
	}()

	// ── Step 2 (optional): TOTP verification ──────────────────────────────
	if req, _ := loginData["totp_required"].(bool); req {
		if totpCode == "" {
			return "", ErrTOTPRequired
		}

		verifyBody, _ := json.Marshal(map[string]string{"code": totpCode})
		verifyReq, _ := http.NewRequest(http.MethodPost, base+"/api/auth/totp/verify", bytes.NewReader(verifyBody))
		verifyReq.Header.Set("Content-Type", "application/json")

		verifyResp, err := c.Do(verifyReq)
		if err != nil {
			return "", fmt.Errorf("totp verify request: %w", err)
		}
		defer verifyResp.Body.Close()

		if verifyResp.StatusCode != http.StatusOK {
			body, _ := io.ReadAll(verifyResp.Body)
			return "", fmt.Errorf("totp verify failed (%d): %s", verifyResp.StatusCode, strings.TrimSpace(string(body)))
		}
	} else {
		if auth, _ := loginData["authenticated"].(bool); !auth {
			return "", fmt.Errorf("login did not return authenticated=true")
		}
	}

	// ── Step 3: Create API token ───────────────────────────────────────────
	tokenBody, _ := json.Marshal(map[string]string{
		"name": "cascade-remote",
	})
	tokenReq, _ := http.NewRequest(http.MethodPost, base+"/api/tokens", bytes.NewReader(tokenBody))
	tokenReq.Header.Set("Content-Type", "application/json")

	tokenResp, err := c.Do(tokenReq)
	if err != nil {
		return "", fmt.Errorf("create token request: %w", err)
	}
	defer tokenResp.Body.Close()

	if tokenResp.StatusCode != http.StatusCreated {
		body, _ := io.ReadAll(tokenResp.Body)
		return "", fmt.Errorf("create token failed (%d): %s", tokenResp.StatusCode, strings.TrimSpace(string(body)))
	}

	var tokenData map[string]any
	if err := json.NewDecoder(tokenResp.Body).Decode(&tokenData); err != nil {
		return "", fmt.Errorf("parse token response: %w", err)
	}
	rawToken, _ := tokenData["raw_token"].(string)
	if rawToken == "" {
		return "", fmt.Errorf("raw_token missing in token creation response")
	}

	return rawToken, nil
}

// Ping checks whether the remote server is reachable and the token is valid.
// Returns nil if healthy.
func Ping(baseURL, token string, skipTLS bool) error {
	base := strings.TrimRight(baseURL, "/")
	req, _ := http.NewRequest(http.MethodGet, base+"/api/health", nil)
	req.Header.Set("Authorization", "Bearer "+token)

	resp, err := clientFor(skipTLS).Do(req)
	if err != nil {
		return fmt.Errorf("ping failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("ping returned %d", resp.StatusCode)
	}
	return nil
}

// VerifyToken checks a protected endpoint using the candidate connection settings.
func VerifyToken(baseURL, token string, skipTLS bool) error {
	req, err := http.NewRequest(http.MethodGet, strings.TrimRight(baseURL, "/")+"/api/users/me", nil)
	if err != nil {
		return errors.New("invalid remote API URL")
	}
	req.Header.Set("Authorization", "Bearer "+token)
	resp, err := clientFor(skipTLS).Do(req)
	if err != nil {
		return errors.New("could not connect to the remote API")
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("remote API returned HTTP %d", resp.StatusCode)
	}
	var user struct {
		ID string `json:"id"`
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, 64<<10)).Decode(&user); err != nil || user.ID == "" {
		return errors.New("unexpected response from the remote API")
	}
	return nil
}
