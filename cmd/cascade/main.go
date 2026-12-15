// Cascade Go/Fiber entry point.
// All managers are initialised in FIX-13 order before the HTTP server starts.
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"
	_ "time/tzdata" // embed timezone database so TZ env var works without system tzdata

	"github.com/gofiber/fiber/v3"
	"github.com/gofiber/fiber/v3/middleware/adaptor"
	"github.com/gofiber/fiber/v3/middleware/recover"

	"github.com/alexnikon/cascade/internal/aliases"
	"github.com/alexnikon/cascade/internal/api"
	"github.com/alexnikon/cascade/internal/awgcap"
	"github.com/alexnikon/cascade/internal/db"
	"github.com/alexnikon/cascade/internal/dnsalias"
	"github.com/alexnikon/cascade/internal/firewall"
	"github.com/alexnikon/cascade/internal/frontend"
	"github.com/alexnikon/cascade/internal/gateway"
	"github.com/alexnikon/cascade/internal/ipset"
	"github.com/alexnikon/cascade/internal/metrics"
	"github.com/alexnikon/cascade/internal/nat"
	"github.com/alexnikon/cascade/internal/prometheusmetrics"
	"github.com/alexnikon/cascade/internal/routing"
	"github.com/alexnikon/cascade/internal/tunnel"
	"github.com/alexnikon/cascade/internal/version"
	"github.com/alexnikon/cascade/internal/webaccess"
)

// Config holds all runtime configuration resolved from flags and ENV.
// Flag takes priority over ENV (standard Go service pattern).
type Config struct {
	DataDir        string // --data-dir / DATA_DIR
	Port           int    // --port / PORT         (TCP, Web UI)
	BindHost       string // --bind / BIND_ADDR    (listen host, default "" = 0.0.0.0)
	WGPort         int    // --wg-port / WG_PORT   (UDP, WireGuard default)
	Host           string // --host / WG_HOST      (required)
	ResetWebAccess bool
	Debug          bool // --debug / DEBUG
}

func serveFrontendIndex(c fiber.Ctx) error {
	page, err := frontend.RenderIndex()
	if err != nil {
		return fmt.Errorf("render frontend index: %w", err)
	}
	c.Set(fiber.HeaderContentType, "text/html; charset=utf-8")
	c.Set(fiber.HeaderCacheControl, "no-store")
	return c.Send(page)
}

func serveFrontendAsset(c fiber.Ctx, path, contentType string) error {
	file, err := frontend.FS().Open(path)
	if err != nil {
		return fmt.Errorf("open frontend asset %s: %w", path, err)
	}
	defer file.Close()

	body, err := io.ReadAll(file)
	if err != nil {
		return fmt.Errorf("read frontend asset %s: %w", path, err)
	}
	c.Set(fiber.HeaderContentType, contentType)
	c.Set("Cache-Control", "no-cache, must-revalidate")
	return c.Send(body)
}

func embeddedStaticMiddleware() fiber.Handler {
	assets := frontend.FS()
	serve := adaptor.HTTPHandler(http.FileServer(assets))
	return func(c fiber.Ctx) error {
		if (c.Method() != fiber.MethodGet && c.Method() != fiber.MethodHead) || !isFrontendStaticPath(c.Path()) {
			return c.Next()
		}
		file, err := assets.Open(c.Path())
		if err != nil {
			return c.Next()
		}
		info, err := file.Stat()
		file.Close()
		if err != nil || info.IsDir() {
			return c.Next()
		}
		return serve(c)
	}
}

func isFrontendStaticPath(path string) bool {
	return path == "/manifest.json" ||
		path == "/sw.js" ||
		strings.HasPrefix(path, "/js/") ||
		strings.HasPrefix(path, "/build/assets/") ||
		strings.HasPrefix(path, "/css/") ||
		strings.HasPrefix(path, "/img/") ||
		strings.HasPrefix(path, "/docs/")
}

func main() {
	cfg := parseConfig()
	metricsBootstrap, err := prometheusmetrics.ConfigFromEnv()
	if err != nil {
		log.Fatalf("metrics config: %v", err)
	}

	log.Printf("Cascade %s (%s)", version.Version, version.GitCommit)
	awgcap.LogVersionCompatibility()

	// Start the optional platform-neutral release manifest checker every 24 h.
	// Runs in a goroutine; first check happens after a 10 s delay so the
	// container is fully online before making the outbound request.
	version.Start()

	// ── Database ──────────────────────────────────────────────────────────────
	// Must be first: all managers depend on db.DB().
	if err := db.Init(cfg.DataDir); err != nil {
		log.Fatalf("db init: %v", err)
	}
	defer db.Close()
	if cfg.ResetWebAccess {
		if err := webaccess.Reset(db.DB()); err != nil {
			log.Fatal(err)
		}
		log.Println("Web access reset. Restart Cascade to restore unrestricted access.")
		return
	}
	networkMode := os.Getenv("NETWORK_MODE")
	if networkMode == "" {
		networkMode = "host"
	}
	webAccess, err := webaccess.New(db.DB(), webaccess.Dependencies{
		Prepare: func(p webaccess.Policy) (webaccess.Prepared, error) {
			if err := webaccess.CheckRuntime(p, cfg.BindHost, networkMode); err != nil {
				return webaccess.Prepared{}, err
			}
			return webaccess.Prepare(db.DB(), p)
		},
		Apply:    webaccess.ApplyKernel,
		Validate: webaccess.CheckLive,
	})
	if err != nil {
		if webAccess == nil {
			log.Fatalf("web access: %v", err)
		}
		// Keep VPN/S2S restoration independent of an unavailable administrative
		// interface or firewall. The HTTP gate remains completely closed.
		log.Printf("web access is closed; SSH recovery may be required: %v", err)
	}
	defer webAccess.Close()
	metricsManager, err := prometheusmetrics.NewManager(db.DB(), metricsBootstrap)
	if err != nil {
		log.Fatalf("metrics settings: %v", err)
	}

	// ── Metrics collector ─────────────────────────────────────────────────────
	// Starts right after DB init — collects CPU/RAM/net every 5 s into SQLite.
	{
		stopMetrics := make(chan struct{})
		metrics.Start(stopMetrics)
		defer close(stopMetrics)
	}

	// ── Auth subsystem ────────────────────────────────────────────────────────
	// Initialise before registering routes so middleware is ready.
	api.InitAuth()

	// ── Fiber app + middleware ────────────────────────────────────────────────
	app := fiber.New(fiber.Config{
		AppName: "Cascade",

		ReadTimeout:  30 * time.Second,
		WriteTimeout: 30 * time.Second,
		IdleTimeout:  60 * time.Second,
		ErrorHandler: errorHandler,
	})

	// Panic recovery — turns panics into HTTP 500 without crashing the server.
	app.Use(recover.New())
	// Prometheus is intentionally outside /api auth so a scraper can use a
	// dedicated optional bearer token without acquiring a UI session.
	metricsServer := prometheusmetrics.NewServer(metricsManager, prometheusmetrics.NewNativeCollector(
		db.DB(), version.Version, version.GitCommit, metricsManager,
	))

	metricsServer.ConfigureProxy(cfg.BindHost, os.Getenv("NETWORK_MODE"))
	app.Get(prometheusmetrics.InternalPath, metricsServer.PublicHandler)
	app.Use(api.WebAccessMiddleware(webAccess))
	app.Get("/_web-access/redirect", func(c fiber.Ctx) error {
		path := strings.Trim(os.Getenv("ADMIN_PATH"), "/")
		if path == "" {
			return c.SendStatus(fiber.StatusNotFound)
		}
		return c.Redirect().Status(fiber.StatusMovedPermanently).To("/" + path + "/")
	})

	// Request logging: log mutations (POST/PATCH/DELETE/PUT) and errors (4xx/5xx).
	// Successful GET requests (200-399) are not logged because periodic frontend
	// polling would otherwise spam the container log.
	app.Use(func(c fiber.Ctx) error {
		start := time.Now()
		err := c.Next()
		status := c.Response().StatusCode()
		if err != nil {
			status = fiber.StatusInternalServerError
			var fiberErr *fiber.Error
			if errors.As(err, &fiberErr) {
				status = fiberErr.Code
			}
		}
		method := c.Method()
		route := "unmatched"
		if matched := c.Route(); matched != nil && matched.Path != "" {
			route = matched.Path
		}
		metrics.RecordHTTPRequest(method, route, status, time.Since(start), responseMetricSize(c))
		if method != "GET" || status >= 400 {
			log.Printf("[%s] %s %s → %d (%s)",
				time.Now().Format("15:04:05"),
				method, c.Path(), status,
				time.Since(start).Round(time.Microsecond),
			)
		}
		return err
	})

	// ── API routes ────────────────────────────────────────────────────────────
	// Must be registered BEFORE the static middleware so /api/* requests are
	// handled by the API handlers and not swallowed by the SPA fallback.
	apiGroup := app.Group("/api")

	// ── Unprotected routes (health + auth) ───────────────────────────────────
	apiGroup.Get("/health", func(c fiber.Ctx) error {
		return c.JSON(fiber.Map{
			"status":  "ok",
			"version": version.Version,
			"host":    cfg.Host,
		})
	})

	// Session login/logout — intentionally not behind AuthMiddleware.
	api.RegisterAuth(apiGroup)

	// Version + update status — unauthenticated so the UI can show it before login.
	api.RegisterVersion(apiGroup)

	// Legacy shims that are safe without auth (lang, release, feature flags).
	api.RegisterCompat(apiGroup)

	// ── Auth gate — all routes below require authentication ───────────────────
	apiGroup.Use(api.AuthMiddleware)

	// Users management (multi-user auth + TOTP setup).
	api.RegisterUsers(apiGroup)
	api.RegisterSessions(apiGroup)

	// API tokens (programmatic access without session/TOTP).
	api.RegisterTokens(apiGroup)

	// Settings + Templates (registered before other managers are ready, but
	// settings package only needs db which is already initialised above).
	api.RegisterSettings(apiGroup)
	api.RegisterDomainAliasDNSSettings(apiGroup)
	api.RegisterMetricsSettings(apiGroup, metricsManager, metricsServer)
	api.RegisterWebAccess(apiGroup, webAccess, cfg.BindHost)

	// Remaining handlers are registered here; they call package-level Get()
	// which is safe after SetInstance calls below.
	api.SetSystemDataDir(cfg.DataDir)
	api.RegisterSystem(apiGroup)
	api.RegisterDashboard(apiGroup)
	api.RegisterInterfaces(apiGroup)
	api.RegisterPeers(apiGroup)
	api.RegisterRouting(apiGroup)
	api.RegisterNat(apiGroup)
	api.RegisterAliases(apiGroup)
	api.RegisterFirewall(apiGroup)
	api.RegisterGateways(apiGroup)
	api.RegisterRemotes(apiGroup)
	api.RegisterSpeedtest(apiGroup)
	api.RegisterDiagnostics(apiGroup)
	api.RegisterMetrics(apiGroup)

	// Legacy shims that require auth (old wireguard/client list → empty array).
	api.RegisterCompatAuth(apiGroup)

	// ── Frontend (embedded templates and static assets) ────────────────────────
	// Registered AFTER all /api/* routes so the SPA fallback does not intercept
	// API requests. The index is rendered from server-side templates; only the
	// public asset tree is exposed through the static filesystem.
	app.Use("/", func(c fiber.Ctx) error {
		if (c.Method() == fiber.MethodGet || c.Method() == fiber.MethodHead) && !isFrontendStaticPath(c.Path()) && !strings.HasPrefix(c.Path(), "/api/") {
			return serveFrontendIndex(c)
		}
		return c.Next()
	})

	//
	// Cache-Control: no-cache for JS/CSS so the browser always revalidates after
	// a server rebuild. Without this, browsers use heuristic caching and may serve
	// a stale app.js for hours even after docker compose down && up.
	app.Use("/js/", func(c fiber.Ctx) error {
		err := c.Next()
		c.Set(fiber.HeaderContentType, "application/javascript; charset=utf-8")
		c.Set("Cache-Control", "no-cache, must-revalidate")
		return err
	})
	app.Use("/css/", func(c fiber.Ctx) error {
		err := c.Next()
		c.Set("Cache-Control", "no-cache, must-revalidate")
		return err
	})
	app.Use("/manifest.json", func(c fiber.Ctx) error {
		if c.Method() != fiber.MethodGet && c.Method() != fiber.MethodHead {
			return c.Next()
		}
		return serveFrontendAsset(c, "/manifest.json", "application/manifest+json; charset=utf-8")
	})
	app.Use("/sw.js", func(c fiber.Ctx) error {
		if c.Method() != fiber.MethodGet && c.Method() != fiber.MethodHead {
			return c.Next()
		}
		script, err := frontend.ServiceWorker()
		if err != nil {
			return fmt.Errorf("render service worker: %w", err)
		}
		c.Set(fiber.HeaderContentType, "application/javascript; charset=utf-8")
		c.Set(fiber.HeaderCacheControl, "no-cache, must-revalidate")
		return c.Send(script)
	})
	app.Use("/", embeddedStaticMiddleware())

	// ── Manager initialisation (FIX-13: strict order) ─────────────────────────
	//
	// Order: ipset/aliases/gateway state/firewall are initialized before the tunnels.
	// tunnel.Init brings up all wg interfaces synchronously.
	// routing.RestoreAll and nat.RestoreAll are called AFTER tunnel.Init so that
	// the wg interfaces exist before we add routes/NAT rules to them.
	//
	// 1. IpsetManager — no kernel ops, just data dir setup.
	ipsetMgr, err := ipset.New(cfg.DataDir)
	if err != nil {
		log.Fatalf("ipset init: %v", err)
	}

	ipsetMgr.StartJobRetention()
	defer ipsetMgr.Close()

	// 2. AliasManager — depends on IpsetManager.
	aliasMgr := aliases.New(ipsetMgr)
	aliases.SetInstance(aliasMgr)

	// 3. GatewayManager — expose initial states while the network is restored.
	gwMgr := gateway.NewManager()
	gatewayNetworkReady := make(chan struct{})
	if err := gwMgr.InitWhenNetworkReady(gatewayNetworkReady); err != nil {
		log.Printf("gateway init warning: %v", err)
	}
	gateway.SetInstance(gwMgr)

	// Register gateway status source for metrics collector.
	// Done after SetInstance so gwMgr is ready before the first tick.
	metrics.RegisterGatewaySource(func() map[string]int {
		gws, err := gwMgr.GetAllGatewaysWithStatus()
		if err != nil {
			return nil
		}
		out := make(map[string]int, len(gws))
		for _, g := range gws {
			status := g.Status
			var code int
			switch status {
			case "healthy":
				code = 3
			case "degraded":
				code = 2
			case "down":
				code = 1
			default: // admin_down, unknown
				code = 0
			}
			out[g.ID] = code
		}
		return out
	})

	// 4. FirewallManager — depends on AliasManager + GatewayManager.
	fwMgr := firewall.New(aliasMgr, gwMgr)
	if err := fwMgr.Init(); err != nil {
		log.Printf("firewall init warning: %v", err)
	}
	firewall.SetInstance(fwMgr)

	// Deleting an alias has to strip the kernel rules that reference its ipsets
	// before those sets can be destroyed. The aliases package cannot reach the
	// firewall manager on its own — the dependency runs the other way — so the
	// rebuild is handed to it here.
	aliasMgr.SetKernelRefsRebuilder(fwMgr.RebuildChains)

	// 5. InterfaceManager — brings up all wg/awg interfaces synchronously.
	//    Must complete before RestoreAll() calls below.
	if _, err := tunnel.Init(cfg.Host); err != nil {
		log.Fatalf("tunnel interface manager init: %v", err)
	}

	webaccess.SetManager(webAccess)

	// 5b. FirewallManager — rebuild PBR routing chains NOW that wg interfaces
	//     are up. The Init() call above (step 4) created iptables chains and
	//     registered the gateway-monitor callback, but applyRoutingForRule()
	//     failed for any rule whose dev= interface did not exist yet.
	//     Re-running RebuildChains() here guarantees "ip route replace default
	//     via X dev wgY table N" executes with wgY already present.
	if err := fwMgr.RebuildChains(); err != nil {
		log.Printf("firewall post-tunnel rebuildChains warning: %v", err)
	}

	// 5c. Client Groups — ensure default group exists, migrate existing peers,
	//     and rebuild all group ipsets from the peers table.
	if _, err := aliasMgr.EnsureDefaultGroup(); err != nil {
		log.Printf("client groups: ensure default: %v", err)
	}
	if err := aliasMgr.AssignPeerToDefaultGroup(); err != nil {
		log.Printf("client groups: assign existing peers: %v", err)
	}
	if err := aliasMgr.RestoreAllGroupIPSets(); err != nil {
		log.Printf("client groups: restore ipsets: %v", err)
	}

	// 6. RouteManager — RestoreAll() adds kernel routes AFTER interfaces exist.
	//    SubscribeToMonitor registers gateway status callbacks for gateway-aware routes.
	//    Must be called before RestoreAll() so that failover state is set up correctly.
	rmgr := routing.New()
	rmgr.SubscribeToMonitor(gwMgr)
	rmgr.RestoreAll()
	routing.SetInstance(rmgr)

	// 7. NatManager — RestoreAll() applies iptables rules AFTER interfaces exist.
	natMgr := nat.New(aliasMgr)
	natMgr.RestoreAll()
	nat.SetInstance(natMgr)
	egressCtx, stopEgressWatch := context.WithCancel(context.Background())
	defer stopEgressWatch()
	go nat.WatchDirectEgress(egressCtx)

	// 7b. Domain alias resolver — recreates the per-alias ipsets, resolves every
	//     configured domain immediately and then refreshes them on their TTLs.
	//     Runs after the alias and firewall managers exist so the sets are ready
	//     for the rules that match them.
	dnsResolver := dnsalias.New(aliasMgr, ipsetMgr)
	if err := dnsResolver.LoadUpstreams(db.DB()); err != nil {
		log.Printf("dnsalias: load upstreams, using system DNS: %v", err)
	}
	dnsalias.SetInstance(dnsResolver)
	dnsResolver.Start()
	aliasMgr.StartAutoRefresh()
	for _, iface := range tunnel.Get().GetAllInterfaces() {
		if err := iface.SyncDomainDNS(); err != nil {
			log.Printf("dnsalias: %s: %v", iface.ID, err)
		}
	}

	// 8. Peer expiry checker — disables peers whose expiredAt has passed.
	//    Runs every 60 s; first check at 30 s after startup.
	{
		stopExpiry := make(chan struct{})
		tunnel.StartExpiryChecker(stopExpiry)
		defer close(stopExpiry)
	}

	// Start measuring after startup tunnel, route, NAT and DNS setup has finished.
	close(gatewayNetworkReady)

	// ── Start HTTP server ──────────────────────────────────────────────────────
	// cfg.BindHost="" → ":port" → listens on all interfaces (0.0.0.0).
	// cfg.BindHost="127.0.0.1" → "127.0.0.1:port" → localhost only (behind reverse proxy).
	addr := fmt.Sprintf("%s:%d", cfg.BindHost, cfg.Port)
	metricsServer.Start()
	log.Printf("Cascade | host=%s | listen=%s (tcp) | wg-port=%d (udp) | data=%s",
		cfg.Host, addr, cfg.WGPort, cfg.DataDir)

	// Run in a goroutine so the signal wait below is not blocked.
	go func() {
		if err := app.Listen(addr, fiber.ListenConfig{DisableStartupMessage: true}); err != nil {
			log.Fatalf("server: %v", err)
		}
	}()

	// ── Graceful shutdown ─────────────────────────────────────────────────────
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGTERM, syscall.SIGINT)
	<-quit

	log.Println("Shutting down gracefully...")

	// Stop tunnel manager first: closes stopCh → polling goroutine runs final
	// FlushTrafficTotals() before exiting → traffic totals saved to SQLite.
	// Must happen before db.Close() so the DB is still open during the flush.
	if mgr := tunnel.Get(); mgr != nil {
		mgr.Stop()
	}
	// Retire the DNS refresh goroutines before the DB closes under them.
	dnsResolver.Stop()
	// Anti-flap route re-resolution timers read the DB when they fire.
	if fw := firewall.Get(); fw != nil {
		fw.StopPendingRouteRestores()
	}
	if err := metricsServer.Shutdown(); err != nil {
		log.Printf("metrics shutdown error: %v", err)
	}

	if err := app.Shutdown(); err != nil {
		log.Printf("shutdown error: %v", err)
	}
	aliasMgr.StopAutoRefresh()
	db.Close()
	log.Println("Bye.")
}

// parseConfig resolves configuration from CLI flags with ENV fallback.
// Flag always wins over ENV — standard pattern for Go services.
func parseConfig() Config {
	var cfg Config

	flag.StringVar(&cfg.DataDir, "data-dir",
		envStr("DATA_DIR", "/etc/wireguard/data"),
		"Path to data directory (JSON storage)")

	flag.IntVar(&cfg.Port, "port",
		envInt("PORT", 8888),
		"Web UI listen port (TCP)")

	flag.StringVar(&cfg.BindHost, "bind",
		envStr("BIND_ADDR", ""),
		"Web UI listen host (default empty = 0.0.0.0; set 127.0.0.1 when behind reverse proxy)")

	flag.IntVar(&cfg.WGPort, "wg-port",
		envInt("WG_PORT", 555),
		"Default WireGuard/AWG listen port (UDP) for new interfaces")

	flag.StringVar(&cfg.Host, "host",
		envStr("WG_HOST", ""),
		"Server public hostname or IP address (optional — can be configured via Settings UI)")

	flag.BoolVar(&cfg.Debug, "debug",
		envBool("DEBUG", false),
		"Enable debug request logging")

	flag.BoolVar(&cfg.ResetWebAccess, "reset-web-access", false, "Reset VPN-only web access; restart the running service afterwards")

	flag.Parse()

	if cfg.Host == "" {
		log.Println("WG_HOST not set — public IP will be resolved via Settings UI or auto-detect")
	}

	return cfg
}

// errorHandler converts errors to JSON responses.
// *fiber.Error (e.g. fiber.NewError(400, "...")) → uses that status code.
// Everything else → 500 Internal Server Error.
func errorHandler(c fiber.Ctx, err error) error {
	code := fiber.StatusInternalServerError
	msg := "Internal Server Error"

	if e, ok := err.(*fiber.Error); ok {
		code = e.Code
		msg = e.Message
	}

	return c.Status(code).JSON(fiber.Map{"error": msg})
}

// ── ENV helpers ───────────────────────────────────────────────────────────────

func envStr(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

func envInt(key string, def int) int {
	if v := os.Getenv(key); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			return n
		}
	}
	return def
}

func envBool(key string, def bool) bool {
	if v := os.Getenv(key); v != "" {
		if b, err := strconv.ParseBool(v); err == nil {
			return b
		}
	}
	return def
}

// Streaming bodies must remain unread so SSE and downloads reach the client
// immediately. Buffered response accounting keeps its existing behavior.
func responseMetricSize(c fiber.Ctx) int {
	if c.Response().IsBodyStream() {
		if length := c.Response().Header.ContentLength(); length > 0 {
			return length
		}
		return 0
	}
	return len(c.Response().Body())
}
