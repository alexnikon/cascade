package api

import (
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gofiber/fiber/v2"

	"github.com/alexnikon/cascade/internal/db"
	"github.com/alexnikon/cascade/internal/routing"
)

func TestUpdateRouteDescription(t *testing.T) {
	if err := db.Init(t.TempDir()); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(db.Close)
	previous := routing.TryGet()
	manager := routing.New()
	routing.SetInstance(manager)
	t.Cleanup(func() { routing.SetInstance(previous) })
	if _, err := db.DB().Exec(`INSERT INTO routes
		(id, destination, description, enabled) VALUES ('lab', '192.0.2.0/24', 'Old comment', 0)`); err != nil {
		t.Fatal(err)
	}

	app := fiber.New()
	app.Patch("/routes/:id", updateRoute)
	for _, tc := range []struct{ body, want string }{
		{`{"metric":42}`, "Old comment"},
		{`{"description":""}`, ""},
		{`{"description":"New comment"}`, "New comment"},
	} {
		req := httptest.NewRequest("PATCH", "/routes/lab", strings.NewReader(tc.body))
		req.Header.Set("Content-Type", "application/json")
		res, err := app.Test(req)
		if err != nil {
			t.Fatal(err)
		}
		res.Body.Close()
		if res.StatusCode != 200 {
			t.Fatalf("PATCH %s returned %d", tc.body, res.StatusCode)
		}
		route, err := manager.GetRoute("lab")
		if err != nil || route == nil {
			t.Fatalf("read saved route: %v", err)
		}
		if route.Description != tc.want {
			t.Fatalf("PATCH %s saved %q, want %q", tc.body, route.Description, tc.want)
		}
	}
}
