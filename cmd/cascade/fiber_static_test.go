package main

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gofiber/fiber/v3"
)

func TestEmbeddedStaticMiddleware(t *testing.T) {
	app := fiber.New()
	app.Use("/*", embeddedStaticMiddleware())
	for _, tc := range []struct {
		method string
		path   string
		status int
	}{
		{http.MethodGet, "/css/tailwind-legacy.css", http.StatusOK},
		{http.MethodGet, "/css/app.css", http.StatusOK},
		{http.MethodGet, "/js/app.js", http.StatusOK},
		{http.MethodHead, "/js/app.js", http.StatusOK},
		{http.MethodGet, "/js/", http.StatusNotFound},
		{http.MethodGet, "/css/missing.css", http.StatusNotFound},
		{http.MethodPost, "/js/app.js", http.StatusNotFound},
	} {
		resp, err := app.Test(httptest.NewRequest(tc.method, tc.path, nil))
		if err != nil {
			t.Fatal(err)
		}
		resp.Body.Close()
		if resp.StatusCode != tc.status {
			t.Errorf("%s %s returned %d, want %d", tc.method, tc.path, resp.StatusCode, tc.status)
		}
	}
}
