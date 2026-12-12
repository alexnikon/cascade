package main

import (
	"net/http/httptest"
	"testing"

	"github.com/gofiber/fiber/v3"
)

func TestFrontendStaticPaths(t *testing.T) {
	tests := []struct {
		path   string
		static bool
	}{
		{path: "/", static: false},
		{path: "/api/session", static: false},
		{path: "/manifest.json", static: true},
		{path: "/sw.js", static: true},
		{path: "/js/pwa.js", static: true},
		{path: "/build/assets/main-a1.js", static: true},
		{path: "/img/pwa-icon-512.png", static: true},
	}

	for _, test := range tests {
		if got := isFrontendStaticPath(test.path); got != test.static {
			t.Errorf("isFrontendStaticPath(%q) = %t, want %t", test.path, got, test.static)
		}
	}
}

type unreadStream struct{}

func (unreadStream) Read([]byte) (int, error) { panic("metrics consumed a response stream") }

func TestResponseMetricSizePreservesStreams(t *testing.T) {
	app := fiber.New()
	app.Get("/", func(ctx fiber.Ctx) error {
		defer ctx.Response().ResetBody()
		ctx.Response().SetBodyString("plain response")
		if size := responseMetricSize(ctx); size != len("plain response") {
			t.Errorf("buffered size %d", size)
		}
		ctx.Response().SetBodyStream(unreadStream{}, -1)
		if size := responseMetricSize(ctx); size != 0 {
			t.Errorf("stream size %d", size)
		}
		ctx.Response().SetBodyStream(unreadStream{}, 128)
		if size := responseMetricSize(ctx); size != 128 {
			t.Errorf("known stream size %d", size)
		}
		if !ctx.Response().IsBodyStream() {
			t.Error("stream was buffered")
		}
		return nil
	})
	res, err := app.Test(httptest.NewRequest(fiber.MethodGet, "/", nil))
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	if res.StatusCode != fiber.StatusOK {
		t.Fatalf("status %d, want %d", res.StatusCode, fiber.StatusOK)
	}
}
