package frontend

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"html"
	"image/png"
	"io"
	"os"
	"regexp"
	"strconv"
	"strings"
	"testing"
	"testing/fstest"
)

func readEmbedded(t *testing.T, name string) string {
	t.Helper()
	if name == "www/js/app.js" {
		return readFrontendJavaScript(t)
	}
	var (
		content []byte
		err     error
	)
	if name == "www/index.html" {
		content, err = RenderIndex()
	} else {
		content, err = assets.ReadFile(name)
	}
	if err != nil {
		t.Fatalf("read %s: %v", name, err)
	}
	return string(content)
}

func readFrontendJavaScript(t *testing.T) string {
	t.Helper()
	paths := []string{
		"www/js/app.js",
		"www/js/utils.js",
		"www/js/notifications.js",
		"www/js/auth.js",
		"www/js/navigation.js",
		"www/js/interfaces.js",
		"www/js/gateways.js",
		"www/js/routing.js",
		"www/js/nat.js",
		"www/js/dashboard.js",
		"www/js/diagnostics.js",
		"www/js/aliases.js",
		"www/js/backup.js",
		"www/js/firewall.js",
		"www/js/peers.js",
		"www/js/poller.js",
		"www/js/settings.js",
		"www/js/wizards.js",
	}
	var combined strings.Builder
	for _, path := range paths {
		content, err := assets.ReadFile(path)
		if err != nil {
			t.Fatalf("read %s: %v", path, err)
		}
		combined.Write(content)
		combined.WriteByte('\n')
	}
	return combined.String()
}

func renderedIndex(t *testing.T) ([]byte, error) {
	t.Helper()
	return renderIndex(buildAssets{})
}

func TestViteBuildSelectsCompiledShell(t *testing.T) {
	fsys := fstest.MapFS{
		"www/build/manifest.json":      {Data: []byte(`{"src/main.js":{"file":"assets/main-a1.js","css":["assets/main-b2.css"]}}`)},
		"www/build/assets/main-a1.js":  {},
		"www/build/assets/main-b2.css": {},
	}
	build, err := readBuildAssets(fsys)
	if err != nil {
		t.Fatal(err)
	}
	page, err := renderIndex(build)
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{
		`<first-run-setup v-if="authenticated === true && showFirstRunSetup"`,
		`@select-backup="pickRestoreFile"`,
		`<auth-screen v-if="authenticated !== true"`,
		`@verify="loginStep2"`,
		`<app-shell v-else-if="authenticated === true"`,
		`v-slot:sidebar`,
		`<app-sidebar ref="sidebar"`,
		`<section-toolbar v-else ref="sectionToolbar"`,
		`<dashboard-page v-if="activePage === 'dashboard'"`,
		`@open-graphs="metricsOpenConfig"`,
		`<diagnostics-page v-if="activePage === 'diagnostics'"`,
		`<nat-page v-if="activePage === 'nat'"`,
		`<routing-page v-if="activePage === 'routing'"`,
		`<gateways-page v-if="activePage === 'gateways'"`,
		`<remotes-page v-if="activePage === 'remotes'"`,
		`<interfaces-page v-if="activePage === 'interfaces'"`,
		`<settings-page v-if="activePage === 'settings'"`,
		`<uplink-wizard-page v-if="activePage === 'wizard-uplink-vpn'"`,
		`<cascade-s2-s-wizard-page v-if="activePage === 'wizard-cascade-s2s'"`,
		`<firewall-page v-if="activePage === 'firewall'"`,
		`<firewall-aliases-page v-if="activePage === 'firewall-aliases'"`,
		`href="/build/assets/main-b2.css"`,
		`src="/build/assets/main-a1.js"`,
	} {
		if !bytes.Contains(page, []byte(want)) {
			t.Errorf("compiled frontend does not contain %s", want)
		}
	}
	for _, old := range []string{"vue.min.js", "vue-i18n", "gridstack@10.3.1", "js/legacy.js", "apexcharts.min.js"} {
		if bytes.Contains(page, []byte(old)) {
			t.Errorf("compiled frontend still loads %s", old)
		}
	}
	for _, old := range []string{
		`id="first-run-form"`,
		`id="login-form"`,
		`id="totp-form"`,
		`<nav id="app-navigation"`,
		`<header v-if="!isWizardPage" class="section-toolbar"`,
		`<template v-if="w.type === 'server-info'">`,
		`<template v-else-if="w.type === 'nat'">`,
		`<template v-else-if="w.type === 'peers'">`,
		`<apexchart`,
		`<div v-if="metricsConfigWidget"`,
		`class="diag-utilities-grid"`,
		`<div v-if="showRouteCreate && activePage === 'routing'"`,
		`<div v-if="showRouteEdit && activePage === 'routing'"`,
		`<div v-if="showGatewayCreate"`,
		`<div v-if="showGroupEdit"`,
		`<div v-if="showNatRuleCreate && activePage === 'nat'"`,
		`ref="legacyFirewallRulesBody"`,
		`<div v-if="showFirewallCreate && activePage === 'firewall'"`,
		`<div v-if="showAliasCreate && activePage === 'firewall-aliases'"`,
		`<div v-if="showAliasEdit && activePage === 'firewall-aliases'"`,
		`<div v-if="showSeparatorModal"`,
	} {
		if bytes.Contains(page, []byte(old)) {
			t.Errorf("compiled frontend also renders legacy markup %s", old)
		}
	}
	delete(fsys, "www/build/assets/main-a1.js")
	if _, err := readBuildAssets(fsys); err == nil {
		t.Error("manifest referring to a missing entry should fail")
	}
}

func TestFrontendTemplatesParseAndRender(t *testing.T) {
	parsed, err := parseTemplates(assets)
	if err != nil {
		t.Fatalf("parse frontend templates: %v", err)
	}
	var rendered bytes.Buffer
	if err := parsed.ExecuteTemplate(&rendered, "base", nil); err != nil {
		t.Fatalf("render frontend templates: %v", err)
	}
	if rendered.Len() == 0 {
		t.Fatal("rendered frontend is empty")
	}
	if strings.Contains(rendered.String(), "[[ template") {
		t.Fatal("rendered frontend contains an unresolved template action")
	}
}

func TestSidebarLogosAreEmbedded(t *testing.T) {
	rendered, err := RenderIndex()
	if err != nil {
		t.Fatal(err)
	}
	for _, logo := range []string{"logo.svg", "logo-dark.svg"} {
		svg, err := assets.ReadFile("www/img/" + logo)
		if err != nil {
			t.Fatal(err)
		}
		src := "data:image/svg+xml;base64," + base64.StdEncoding.EncodeToString(svg)
		if !strings.Contains(html.UnescapeString(string(rendered)), src) {
			t.Errorf("rendered sidebar is missing embedded %s", logo)
		}
	}
}

func TestFrontendRenderedPagePreservesCriticalDOMContracts(t *testing.T) {
	content, err := renderIndex(buildAssets{})
	if err != nil {
		t.Fatalf("render frontend index: %v", err)
	}
	index := string(content)
	for _, expected := range []string{
		`id="app-navigation"`,
		`key="page-dashboard"`,
		`id="dashboard-grid"`,
		`key="page-interfaces"`,
		`v-if="activePage === 'settings'"`,
		`v-if="activePage === 'gateways'"`,
		`v-if="showQuickPeerCreate"`,
		`v-if="showInterfaceCreate"`,
		`v-if="showTOTPSetupModal"`,
		`v-if="showNewTokenModal"`,
		`src="./js/pwa.js"`,
		`<script type="module" src="./js/legacy.js"></script>`,
	} {
		if !strings.Contains(index, expected) {
			t.Errorf("rendered frontend does not contain %q", expected)
		}
	}
	if pwa := strings.Index(index, `src="./js/pwa.js"`); pwa < 0 {
		t.Fatal("rendered frontend does not contain the PWA helper")
	} else if app := strings.Index(index, `<script type="module" src="./js/legacy.js"></script>`); app < pwa {
		t.Fatal("application module is loaded before the PWA helper")
	}
}

func TestFrontendAppUsesNativeModules(t *testing.T) {
	app := readEmbedded(t, "www/js/app.js")
	for _, expected := range []string{
		"import { API } from './api.js';",
		"    bytes,",
		"...interfaceMethods,",
		"...pollerMethods,",
	} {
		if !strings.Contains(app, expected) {
			t.Errorf("app.js does not contain module coordinator contract %q", expected)
		}
	}
	for _, path := range []string{
		"www/js/api.js",
		"www/js/interfaces.js",
		"www/js/poller.js",
	} {
		if _, err := assets.ReadFile(path); err != nil {
			t.Fatalf("read imported frontend module %s: %v", path, err)
		}
	}

}

func TestFrontendRefreshPathsHaveRuntimeGuards(t *testing.T) {
	app := readFrontendJavaScript(t)
	for _, expected := range []string{
		"this.refreshPeersPromiseKey === requestKey",
		"this.refreshAllPeersPromiseKey === remoteKey",
		"this.peerRefreshSeq",
		"this.allPeerRefreshSeq",
		"interfaceId !== this.activeInterfaceId",
		"remoteKey !== (this.activeRemoteId || 'local')",
		"this.selectedPeersLoading = true",
		"this.allPeersLoading = true",
		"this.gatewaysRefreshPromise",
		"this.metricsTickPromise",
		"this.peerMutationInFlight",
	} {
		if !strings.Contains(app, expected) {
			t.Errorf("frontend refresh coordinator does not contain %q", expected)
		}
	}

	index, err := renderedIndex(t)
	if err != nil {
		t.Fatalf("render frontend index: %v", err)
	}
	for _, expected := range []string{
		"interfacesLoading && !interfacesLoaded",
		"interfacesError && !interfacesLoaded",
		"allPeersLoading && !allPeersLoaded",
		"selectedPeersLoading && !selectedPeersLoaded",
		"gatewaysLoading && !gatewaysLoaded",
	} {
		if !strings.Contains(string(index), expected) {
			t.Errorf("rendered frontend does not distinguish loading state with %q", expected)
		}
	}
}

func TestFrontendStaticAssetsExcludeTemplateSources(t *testing.T) {
	for _, path := range []string{"/js/app.js", "/css/app.css"} {
		file, err := FS().Open(path)
		if err != nil {
			t.Fatalf("open %s: %v", path, err)
		}
		body, readErr := io.ReadAll(file)
		file.Close()
		if readErr != nil {
			t.Fatalf("read %s: %v", path, readErr)
		}
		if len(body) == 0 {
			t.Fatalf("read %s: empty body", path)
		}
	}

	if file, err := FS().Open("/templates/base.html"); err == nil {
		file.Close()
		t.Fatal("template source is exposed through the public asset filesystem")
	}
	if file, err := FS().Open("/index.html"); err == nil {
		file.Close()
		t.Fatal("the removed monolithic index is still exposed through the public asset filesystem")
	}
}

func TestFrontendTemplateParseFailsForMalformedOrMissingTemplates(t *testing.T) {
	files := func(base string) fstest.MapFS {
		return fstest.MapFS{
			"templates/base.html":            &fstest.MapFile{Data: []byte(base)},
			"templates/components/stub.html": &fstest.MapFile{Data: []byte(`[[ define "stub" ]][[ end ]]`)},
			"templates/views/stub.html":      &fstest.MapFile{Data: []byte(`[[ define "view" ]][[ end ]]`)},
			"templates/modals/stub.html":     &fstest.MapFile{Data: []byte(`[[ define "modal" ]][[ end ]]`)},
		}
	}

	if _, err := parseTemplates(files(`[[ define "base" ]]`)); err == nil {
		t.Fatal("malformed template parsed successfully")
	}
	if _, err := parseTemplates(files(`[[ define "base" ]][[ template "missing" . ]][[ end ]]`)); err == nil {
		t.Fatal("template with missing partial parsed successfully")
	}
}

func TestFrontendDefinesEveryDarkTextUtility(t *testing.T) {
	indexContent, err := renderedIndex(t)
	if err != nil {
		t.Fatalf("read index.html: %v", err)
	}
	cssContent, err := assets.ReadFile("www/css/app.css")
	if err != nil {
		t.Fatalf("read app.css: %v", err)
	}

	classes := regexp.MustCompile(`dark:text-[A-Za-z0-9-]+`).FindAllString(string(indexContent), -1)
	seen := make(map[string]struct{}, len(classes))
	for _, className := range classes {
		if _, ok := seen[className]; ok {
			continue
		}
		seen[className] = struct{}{}
		selector := "." + strings.ReplaceAll(className, ":", `\:`) + ":where"
		if !strings.Contains(string(cssContent), selector) {
			t.Errorf("app.css does not define %s", className)
		}
	}
}

func TestEmbeddedAPIGuideUsesCanonicalEnglishDocument(t *testing.T) {
	viewerContent, err := assets.ReadFile("www/docs/api-viewer.html")
	if err != nil {
		t.Fatalf("read API viewer: %v", err)
	}
	viewer := string(viewerContent)
	if !strings.Contains(viewer, `fetch('./API.md')`) {
		t.Fatal("API viewer does not load canonical API.md")
	}
	for _, obsolete := range []string{"lang-toggle", "setLang", "getLang", "btn-ru"} {
		if strings.Contains(viewer, obsolete) {
			t.Errorf("API viewer still contains obsolete language selector symbol %q", obsolete)
		}
	}
	if _, err := assets.ReadFile("www/docs/API.md"); err != nil {
		t.Fatalf("read canonical embedded API.md: %v", err)
	}
	indexContent, err := renderedIndex(t)
	if err != nil {
		t.Fatalf("read index.html: %v", err)
	}
	if !strings.Contains(string(indexContent), `href="./docs/api-viewer.html"`) {
		t.Fatal("frontend does not link to the canonical API viewer URL")
	}
}

func TestSafariChromeThemeUsesSingleRuntimeMeta(t *testing.T) {
	content, err := renderedIndex(t)
	if err != nil {
		t.Fatalf("read index.html: %v", err)
	}
	index := string(content)
	if got := strings.Count(index, `<meta name="theme-color"`); got != 1 {
		t.Fatalf("theme-color meta count = %d, want 1", got)
	}
	for _, expected := range []string{
		`<meta name="color-scheme" content="light dark">`,
		`root.style.colorScheme = dark ? 'dark' : 'light';`,
		`root.style.setProperty('--browser-chrome-color', chromeColor);`,
		`statusBar.setAttribute('content', dark ? 'black-translucent' : 'default');`,
	} {
		if !strings.Contains(index, expected) {
			t.Errorf("index.html does not contain Safari chrome theme contract %q", expected)
		}
	}
}

func TestFrontendDarkThemeHasReadableTextDefaults(t *testing.T) {
	content, err := renderedIndex(t)
	if err != nil {
		t.Fatalf("read index.html: %v", err)
	}
	index := string(content)
	for _, expected := range []string{
		".dark .app-main-content,",
		".dark .modal-panel,",
		"color: var(--text-primary);",
		`class="section-title dark:text-neutral-200">{{ sectionTitle }}`,
		`text-orange-600 dark:text-orange-400`,
		`text-red-600 dark:text-red-400`,
		`class="toast-card"`,
		`:aria-live="toast.type === 'error' ? 'assertive' : 'polite'"`,
		`theme === 'dark' ? 'padding:4px 20px; color:#d4d4d4;'`,
	} {
		if !strings.Contains(index, expected) {
			t.Errorf("index.html does not contain dark-theme safeguard %q", expected)
		}
	}
}

func TestFrontendNavigationThemeAndDashboardDefaults(t *testing.T) {
	indexContent, err := renderedIndex(t)
	if err != nil {
		t.Fatalf("read index.html: %v", err)
	}
	app, index := readFrontendJavaScript(t), string(indexContent)

	for _, expected := range []string{
		`const themes = ['light', 'dark', 'auto'];`,
		`this.uiTheme = themes[(currentIndex + 1) % themes.length];`,
		`subnetPool:       '10.10.0.0/16'`,
		`gatewayWindowSeconds:     60`,
		`{ id: 'w-server-info',   type: 'server-info',   x: 0, y: 0, w: 4, h: 4 }`,
		`{ id: 'w-gateways',      type: 'gateways',       x: 4, y: 0, w: 4, h: 4 }`,
		`{ id: 'w-output-traffic', type: 'monitoring',     x: 8, y: 0, w: 4, h: 4, graphs: [], title: 'Output Traffic', period: '5m' }`,
		`{ id: 'w-interfaces',    type: 'interfaces',     x: 0, y: 4, w: 6, h: 5 }`,
		`{ id: 'w-peers',         type: 'peers',          x: 6, y: 4, w: 6, h: 9 }`,
		`{ id: 'w-peers-summary', type: 'peers-summary',  x: 0, y: 9, w: 3, h: 4 }`,
		`{ id: 'w-traffic',       type: 'traffic',        x: 3, y: 9, w: 3, h: 4 }`,
		`protocol === 'wireguard-1.0' || protocol === 'wireguard'`,
		`if (protocol === 'amneziawg-2.0') return 'AWG2.0';`,
		`if (protocol === 'amneziawg-3.1') return 'AWG3.1';`,
	} {
		if !strings.Contains(app, expected) {
			t.Errorf("app.js does not contain %q", expected)
		}
	}

	for _, expected := range []string{
		`placeholder="10.10.0.0/16"`,
		`(e.g. 10.10.0.1/24)`,
		`>Window (sec)</label>`,
		`:aria-label="themeLabel"`,
		`>{{ uiTheme }}</span>`,
		`.dashboard-toolbar {`,
		`position: relative;`,
		`.dashboard-scroll {`,
		`class="dashboard-toolbar flex items-center justify-between"`,
		`class="grid-stack" id="dashboard-grid"`,
		`'dashboard-active': activePage === 'dashboard'`,
		`'dashboard-main-content': activePage === 'dashboard'`,
		`.app-main-content.dashboard-main-content { padding-inline: 0; }`,
		`class="dashboard-page"`,
		`class="dashboard-scroll"`,
		`>{{ activePageLabel }}</div>`,
		`class="app-nav-divider nav-server"`,
		`style="padding: 8px 8px 0;" class="app-nav-menu"`,
	} {
		if !strings.Contains(index, expected) {
			t.Errorf("index.html does not contain %q", expected)
		}
	}
	if strings.Contains(index, ".dashboard-toolbar {\n    position: sticky;") {
		t.Error("dashboard toolbar still uses scroll-reactive sticky positioning")
	}

	for _, obsolete := range []string{
		"UI_CHART_TYPES", "CHART_COLORS", "uiChartType", "uiShowCharts",
		"toggleCharts", "updateCharts", "transferTxSeries", "transferRxSeries",
	} {
		if strings.Contains(app, obsolete) || strings.Contains(index, obsolete) {
			t.Errorf("legacy peer chart symbol %q is still embedded", obsolete)
		}
	}
	if strings.Contains(index, "Traffic Charts") {
		t.Error("legacy Traffic Charts setting is still embedded")
	}
	if got := strings.Count(app, `breakpoints: [{ w: 1023, c: 1, layout: 'list' }]`); got != 1 {
		t.Errorf("responsive GridStack breakpoint count = %d, want 1", got)
	}
	if strings.Contains(app, `breakpoints: [{ w: 1024, c: 1, layout: 'list' }]`) {
		t.Error("GridStack still switches to compact layout at the desktop 1024px boundary")
	}
}

func TestFrontendLoadsDashboardPeersImmediatelyAfterLogin(t *testing.T) {
	app := readFrontendJavaScript(t)

	loginStart := strings.Index(app, "async _onLoginSuccess() {")
	if loginStart == -1 {
		t.Fatal("app.js does not define _onLoginSuccess")
	}
	loginEnd := strings.Index(app[loginStart:], "\nlogout(e) {")
	if loginEnd == -1 {
		t.Fatal("app.js does not delimit _onLoginSuccess")
	}
	loginFlow := app[loginStart : loginStart+loginEnd]
	for _, expected := range []string{
		"this.loadTunnelInterfaces().then(() => {",
		"if (!this.activeInterfaceId) this.refreshAllPeers();",
	} {
		if !strings.Contains(loginFlow, expected) {
			t.Errorf("post-login flow does not contain %q", expected)
		}
	}
}

func TestFrontendHandlesUnknownDevelopmentBuildUpdateStatus(t *testing.T) {
	app := readEmbedded(t, "www/js/app.js")
	for _, expected := range []string{
		"this.versionInfo.updateStatus === 'unknown'",
		"Current development build cannot be compared.",
	} {
		if !strings.Contains(app, expected) {
			t.Errorf("version UI does not contain %q", expected)
		}
	}
}

func TestFrontendUsesConsistentButtonRadius(t *testing.T) {
	cssContent, err := assets.ReadFile("www/css/app.css")
	if err != nil {
		t.Fatalf("read app.css: %v", err)
	}
	indexContent, err := renderedIndex(t)
	if err != nil {
		t.Fatalf("read index.html: %v", err)
	}
	css, index := string(cssContent), string(indexContent)
	if !strings.Contains(css, "button,\n.btn {") ||
		!strings.Contains(css, "  border-radius: 0.5rem !important;") {
		t.Error("app.css does not enforce the System Backup button radius")
	}
	if !strings.Contains(css, "button.rounded-full,\n.btn.rounded-full {\n  border-radius: 9999px !important;") {
		t.Error("app.css does not preserve fully rounded controls")
	}
	for _, radius := range []string{"4px", "5px", "7px"} {
		compact := `button[style*="border-radius:` + radius + `"],`
		spaced := `button[style*="border-radius: ` + radius + `"] {` + "\n  border-radius: " + radius + " !important;"
		if !strings.Contains(css, compact) || !strings.Contains(css, spaced) {
			t.Errorf("app.css does not preserve intentional inline radius %s", radius)
		}
	}
	if !strings.Contains(css, "button.ui-tab-button {\n  border-radius: 0 !important;") {
		t.Error("app.css does not remove the radius from tab buttons")
	}
	if !strings.Contains(css, "button.interface-filter-button {\n  border-radius: 0.5rem !important;") {
		t.Error("app.css does not preserve the Interfaces filter radius")
	}
	if got := strings.Count(index, `class="interface-filter-button font-medium transition text-sm"`); got != 2 {
		t.Errorf("Interfaces filter button count = %d, want 2", got)
	}
	if got := strings.Count(strings.ReplaceAll(index, "btn interface-import-button ", "btn "), `class="btn flex items-center gap-1 rounded-lg text-sm font-medium transition"`); got != 2 {
		t.Errorf("Interfaces primary action button count = %d, want 2", got)
	}
	for _, expected := range []string{
		`.awg-generator-segmented button.is-active {`,
		`.dark .awg-generator-segmented button.is-active {`,
		`.awg-generator-segmented button.is-active {`,
		`background: #16a34a;`,
		`border-radius: 7px;`,
		`@click="generateForm.protocolVersion='2.0'" :class="{ 'is-active': generateForm.protocolVersion === '2.0' }"`,
		`class="rounded-lg overflow-hidden dark:border-neutral-500"`,
	} {
		if !strings.Contains(index, expected) {
			t.Errorf("index.html does not contain tab safeguard %q", expected)
		}
	}
}

func TestFrontendUserBadgesAndMobileInterfaceActions(t *testing.T) {
	cssContent, err := assets.ReadFile("www/css/app.css")
	if err != nil {
		t.Fatalf("read app.css: %v", err)
	}
	indexContent, err := renderedIndex(t)
	if err != nil {
		t.Fatalf("read index.html: %v", err)
	}
	css, index := string(cssContent), string(indexContent)

	for _, expected := range []string{
		`class="user-identity"`,
		`class="user-identity-name"`,
		`class="user-badge user-badge-admin"`,
		`.user-identity {`,
		`align-items: center;`,
		`flex-wrap: wrap;`,
		`.user-badge {`,
		`border-radius: 9999px;`,
		`min-height: 24px;`,
		`style="gap:20px; margin-bottom:10px;"`,
		`class="interface-peer-actions flex md:block md:flex-shrink-0"`,
		`border-radius: 10px;`,
		`min-width: 44px;`,
		`height: 44px;`,
		`.dark .interface-peer-action {
  background: transparent !important;
  border: 0 !important;`,
		`role="button" tabindex="0" aria-label="Restore interface"`,
		`@keydown.enter.prevent="$refs.restoreInterfaceInput.click()"`,
		`@keydown.space.prevent="$refs.restoreInterfaceInput.click()"`,
		`ref="restoreInterfaceInput"`,
	} {
		if !strings.Contains(index, expected) && !strings.Contains(css, expected) {
			t.Errorf("frontend does not contain badge/action safeguard %q", expected)
		}
	}
	if got := strings.Count(index, `class="user-badge`); got != 3 {
		t.Errorf("user badge count = %d, want 3", got)
	}
	if got := strings.Count(index, `class="interface-peer-action`); got != 5 {
		t.Errorf("interface action class count = %d, want 5 including the group", got)
	}
	actionStart := strings.Index(index, `class="interface-peer-actions flex md:block md:flex-shrink-0"`)
	if actionStart < 0 {
		t.Fatal("Interfaces peer action group not found")
	}
	actionEnd := strings.Index(index[actionStart:], `<div v-for="peer in selectedInterfacePeers"`)
	if actionEnd < 0 {
		t.Fatal("Interfaces peer action group end not found")
	}
	actions := index[actionStart : actionStart+actionEnd]
	for _, obsolete := range []string{"showPeerCreate", "createPeer", "peerCreate.mode"} {
		if strings.Contains(index, obsolete) {
			t.Errorf("retired manual client dialog reference %q remains", obsolete)
		}
	}
	for _, obsolete := range []string{"max-md:border-r-0", "max-md:border-x-0", "max-md:border-l-0", "rounded-l-full", "rounded-r-full"} {
		if strings.Contains(actions, obsolete) {
			t.Errorf("Interfaces mobile action group still contains %q", obsolete)
		}
	}
}

func TestFrontendClientCardsDoNotRenderAvatars(t *testing.T) {
	indexContent, err := renderedIndex(t)
	if err != nil {
		t.Fatalf("read index.html: %v", err)
	}
	cssContent, err := assets.ReadFile("www/css/app.css")
	if err != nil {
		t.Fatalf("read app.css: %v", err)
	}
	index, css := string(indexContent), string(cssContent)

	for _, obsolete := range []string{"<!-- Avatar -->", `client.avatar`, `peer.avatar`} {
		if strings.Contains(index, obsolete) {
			t.Errorf("client card still contains avatar markup %q", obsolete)
		}
	}
	if got := strings.Count(index, `class="peer-online-indicator"`); got != 2 {
		t.Errorf("peer status indicator count = %d, want 2", got)
	}
	for _, expected := range []string{
		`.peer-online-indicator {`,
		`background: #22c55e;`,
		`height: 8px;`,
		`width: 8px;`,
	} {
		if !strings.Contains(css, expected) {
			t.Errorf("app.css does not preserve connection status with %q", expected)
		}
	}
}

func TestInterfacesPeerStatusAndEditHover(t *testing.T) {
	indexContent, err := renderedIndex(t)
	if err != nil {
		t.Fatalf("read index.html: %v", err)
	}
	cssContent, err := assets.ReadFile("www/css/app.css")
	if err != nil {
		t.Fatalf("read app.css: %v", err)
	}
	index := string(indexContent)
	css := string(cssContent)
	interfacesStart := strings.Index(index, `key="page-interfaces"`)
	if interfacesStart == -1 {
		t.Fatal("Interfaces page marker not found")
	}
	interfaces := index[interfacesStart:]

	for expected, want := range map[string]int{
		`peer.enabled === true && peer.latestHandshakeAt`: 2,
		`? '#22c55e' : '#9ca3af'`:                         2,
		`peer.enabled === false ? 'Disabled'`:             2,
		`? 'Inactive' : 'Never connected'`:                2,
	} {
		if got := strings.Count(interfaces, expected); got != want {
			t.Errorf("Interfaces status expression %q count = %d, want %d", expected, got, want)
		}
	}

	editHover := regexp.MustCompile(`(?s)<button @click="openPeerEdit\(peer\)".{0,300}class="peer-action-button"`)
	if got := len(editHover.FindAllString(interfaces, -1)); got != 2 {
		t.Errorf("Interfaces Edit buttons in action groups = %d, want 2", got)
	}
	if strings.Contains(interfaces, `style="hover:background`) {
		t.Error("Interfaces still contains invalid inline hover style")
	}

	for markup, want := range map[string]int{
		`class="peer-row-controls text-gray-400 dark:text-neutral-400"`: 2,
		`class="peer-action-group"`:                                     2,
		`class="peer-action-button"`:                                    6,
		`class="button-danger icon-delete peer-action-button"`:          2,
	} {
		if got := strings.Count(interfaces, markup); got != want {
			t.Errorf("Interfaces action markup %q count = %d, want %d", markup, got, want)
		}
	}
	controlsBeforeSwitch := regexp.MustCompile(`(?s)<button @click="peerDelete = peer".{0,1000}?</button>\s+</div>\s+<div @click="disablePeer\(peer\)"`)
	if got := len(controlsBeforeSwitch.FindAllString(interfaces, -1)); got != 2 {
		t.Errorf("Interfaces action groups before the enable switch = %d, want 2", got)
	}
	resetBeforeDelete := regexp.MustCompile(`(?s)<button @click="resetPeerTraffic\(peer\)"\s+title="Reset trafic" aria-label="Reset trafic" :disabled="peerTrafficResetInFlight".{0,800}?</button>\s+<button @click="peerDelete = peer"`)
	if got := len(resetBeforeDelete.FindAllString(interfaces, -1)); got != 2 {
		t.Errorf("Interfaces Reset traffic buttons before Delete = %d, want 2", got)
	}
	for _, expected := range []string{
		`.peer-row-controls {`,
		`flex-wrap: wrap;`,
		`.peer-action-group {`,
		`background: transparent;`,
		`grid-auto-columns: var(--row-action-size);`,
		`grid-auto-flow: column;`,
		`.dark .peer-action-group,`,
		`.peer-action-button:not(.icon-delete):not(:disabled):not(.is-disabled):hover,`,
		`color: var(--accent-blue, #2563eb) !important;`,
		`.peer-action-button:focus-visible,`,
		`pointer-events: none;`,
	} {
		if !strings.Contains(css, expected) {
			t.Errorf("peer action CSS does not contain %q", expected)
		}
	}
	if got := strings.Count(interfaces, `class="border-t-2 border-b-2 border-transparent">{{peer.name}}</span>`); got != 0 {
		t.Errorf("Interfaces peer names with transparent border classes = %d, want 0", got)
	}
	if got := strings.Count(interfaces, `<span>{{peer.name}}</span>`); got != 2 {
		t.Errorf("borderless Interfaces peer names = %d, want 2", got)
	}
}

func TestFrontendCreatedAPITokenModalContainsLongCredentials(t *testing.T) {
	indexContent, err := renderedIndex(t)
	if err != nil {
		t.Fatalf("read index.html: %v", err)
	}
	cssContent, err := assets.ReadFile("www/css/app.css")
	if err != nil {
		t.Fatalf("read app.css: %v", err)
	}
	index, css := string(indexContent), string(cssContent)
	modalStart := strings.Index(index, `v-if="showNewTokenModal"`)
	if modalStart < 0 {
		t.Fatal("created API token modal not found")
	}
	modalEnd := strings.Index(index[modalStart:], `v-if="aliasTooltip"`)
	if modalEnd < 0 {
		t.Fatal("created API token modal end not found")
	}
	modal := index[modalStart : modalStart+modalEnd]

	for _, expected := range []string{
		`class="modal-panel modal-panel-md api-token-created-modal`,
		`class="api-token-copy-row"`,
		`class="api-token-value`,
		`class="api-token-usage`,
	} {
		if !strings.Contains(modal, expected) {
			t.Errorf("created API token modal does not contain %q", expected)
		}
	}
	for _, expected := range []string{
		`.api-token-copy-row {`,
		`grid-template-columns: minmax(0, 1fr) auto;`,
		`overflow-wrap: anywhere;`,
		`@media (max-width: 479px) {`,
		`min-height: 44px;`,
	} {
		if !strings.Contains(css, expected) {
			t.Errorf("API token modal CSS does not contain %q", expected)
		}
	}
}

func TestFrontendBackupModalDimsLaterSettingsPanels(t *testing.T) {
	indexContent, err := renderedIndex(t)
	if err != nil {
		t.Fatalf("read index.html: %v", err)
	}
	cssContent, err := assets.ReadFile("www/css/app.css")
	if err != nil {
		t.Fatalf("read app.css: %v", err)
	}
	index, css := string(indexContent), string(cssContent)

	for _, expected := range []string{
		`:class="{ 'settings-backup-modal-open': showBackupModal }"`,
		`class="settings-backup-modal fixed inset-0`,
	} {
		if !strings.Contains(index, expected) {
			t.Errorf("backup modal stacking safeguard does not contain %q", expected)
		}
	}
	for _, expected := range []string{
		`.settings-backup-modal-open > .shadow-md {`,
		`-webkit-backdrop-filter: none !important;`,
		`backdrop-filter: none !important;`,
		`.settings-backup-modal {`,
		`z-index: 1000;`,
	} {
		if !strings.Contains(css, expected) {
			t.Errorf("backup modal stacking CSS does not contain %q", expected)
		}
	}
}

func TestFrontendMetricsSettingsCardAndBindings(t *testing.T) {
	vite, err := os.ReadFile("src/pages/SettingsPage.vue")
	if err != nil {
		t.Fatal(err)
	}
	for _, entry := range []struct {
		name   string
		markup string
	}{
		{"legacy", readEmbedded(t, "templates/views/settings.html")},
		{"vite", string(vite)},
	} {
		t.Run(entry.name, func(t *testing.T) {
			users := strings.Index(entry.markup, `<p class="text-xl font-medium dark:text-neutral-200">Users</p>`)
			metrics := strings.Index(entry.markup, `<p class="text-xl font-medium dark:text-neutral-200">Metrics</p>`)
			backup := strings.Index(entry.markup, `<p class="text-xl font-medium dark:text-neutral-200">System Backup</p>`)
			if users < 0 || metrics < 0 || backup < 0 || !(users < metrics && metrics < backup) {
				t.Fatalf("Metrics card must be located after Users and before System Backup")
			}
			for _, expected := range []string{
				`v-model="metricsSettings.enabled"`,
				`v-model.number="metricsSettings.port"`,
				`v-model="metricsSettings.mode"`,
				`v-model="metricsSettings.interfaceId"`,
				`v-model="metricsSettings.token"`,
				`v-model="metricsSettings.historyEnabled"`,
				`@click="saveMetricsSettings"`,
				`:disabled="!metricsSettings.canManage"`,
			} {
				if !strings.Contains(entry.markup, expected) {
					t.Fatalf("Metrics card missing %q", expected)
				}
			}
			if strings.Contains(entry.markup, `Connected peer threshold (seconds)`) {
				t.Fatal("connected peer threshold must be fixed")
			}
			if strings.Contains(entry.markup, `v-model.trim="metricsSettings.path"`) {
				t.Fatal("Metrics path must not be editable")
			}
		})
	}

	app := readEmbedded(t, "www/js/app.js")
	api := readEmbedded(t, "www/js/api.js")
	for _, expected := range []string{"loadMetricsSettings", "saveMetricsSettings", "clearToken"} {
		if !strings.Contains(app, expected) {
			t.Fatalf("app.js missing %q", expected)
		}
	}
	for _, expected := range []string{"getMetricsSettings", "updateMetricsSettings", "/settings/metrics"} {
		if !strings.Contains(api, expected) {
			t.Fatalf("api.js missing %q", expected)
		}
	}
}

func TestFrontendDiagnosticsUtilitiesMobileLayout(t *testing.T) {
	cssContent, err := assets.ReadFile("www/css/app.css")
	if err != nil {
		t.Fatalf("read app.css: %v", err)
	}
	indexContent, err := renderedIndex(t)
	if err != nil {
		t.Fatalf("read index.html: %v", err)
	}
	css, index := string(cssContent), string(indexContent)

	for _, expected := range []string{
		`class="diag-utilities-grid"`,
		`class="diag-utility-terminal ping-terminal rounded"`,
	} {
		if !strings.Contains(index, expected) {
			t.Errorf("Diagnostics Utilities does not contain responsive hook %q", expected)
		}
	}
	for className, want := range map[string]int{
		`class="diag-utility-card rounded-lg"`: 2,
		`class="diag-utility-fields"`:          2,
		`class="diag-utility-actions"`:         2,
	} {
		if got := strings.Count(index, className); got != want {
			t.Errorf("Diagnostics Utilities hook %q count = %d, want %d", className, got, want)
		}
	}
	for _, expected := range []string{
		`@media (max-width: 767px) {`,
		`.diag-utilities-grid {`,
		`flex-direction: column;`,
		`.diag-utility-card {`,
		`flex: 1 1 auto !important;`,
		`.diag-utility-fields > div {`,
		`min-width: 0 !important;`,
		`.diag-utility-actions {`,
		`.diag-utility-terminal {`,
		`overflow-x: auto;`,
	} {
		if !strings.Contains(css, expected) {
			t.Errorf("app.css does not contain mobile Utilities safeguard %q", expected)
		}
	}
}

func TestFrontendUsesSharedVisibilityAwarePoller(t *testing.T) {
	app := readFrontendJavaScript(t)
	for _, expected := range []string{
		"startResourcePoller()",
		"document.addEventListener('visibilitychange'",
		"this.resourcePollTick().catch(console.error)",
		"}, 5000);",
		"this.api.getAllTunnelPeers()",
	} {
		if !strings.Contains(app, expected) {
			t.Errorf("app.js does not contain %q", expected)
		}
	}
	if strings.Contains(app, "}, 1000);") {
		t.Error("app.js still contains a one-second polling interval")
	}
}

func TestFrontendAPIExposesAggregatePeers(t *testing.T) {
	content, err := assets.ReadFile("www/js/api.js")
	if err != nil {
		t.Fatalf("read api.js: %v", err)
	}
	api := string(content)
	if !strings.Contains(api, "async getAllTunnelPeers()") || !strings.Contains(api, "path: '/peers'") {
		t.Error("api.js does not expose the aggregate peer endpoint")
	}
}

func TestFrontendUsesManifestReleaseLinks(t *testing.T) {
	content, err := renderedIndex(t)
	if err != nil {
		t.Fatalf("read index.html: %v", err)
	}
	index := string(content)
	if !strings.Contains(index, `v-if="versionInfo.releaseURL" :href="versionInfo.releaseURL"`) {
		t.Error("index.html does not use the release URL supplied by the update manifest")
	}
	if strings.Contains(index, "https://github.com/alexnikon/cascade/releases") {
		t.Error("index.html contains a hard-coded release provider fallback")
	}
}

func TestFrontendContainsUIIssueRegressions(t *testing.T) {
	indexContent, err := renderedIndex(t)
	if err != nil {
		t.Fatalf("read index.html: %v", err)
	}
	app := readFrontendJavaScript(t)
	index := string(indexContent)

	for _, expected := range []string{
		"dashSavePeersView(widgetId)",
		"dashResetPeersView(widgetId)",
		"dashPeersViewDirty(widgetId)",
		"peerFilter: state.iface",
		"peerSort: state.sort",
		"metricsPruneUnavailableGraphs(snap)",
		"copyPublicIP()",
		"position:'topRight'",
	} {
		if !strings.Contains(app, expected) {
			t.Errorf("app.js does not contain %q", expected)
		}
	}

	for _, expected := range []string{
		"Edit details",
		"Save & Close",
		"dashPeersViewDirty(w.id) ? dashSavePeersView(w.id) : dashResetPeersView(w.id)",
		"title=\"Copy public IP\"",
		"@click=\"peerEditForm.expiredAt = ''\"",
	} {
		if !strings.Contains(index, expected) {
			t.Errorf("index.html does not contain %q", expected)
		}
	}
	if got := strings.Count(index, "@click=\"dismissToast(toast.id)\""); got != 1 {
		t.Errorf("toast dismiss control count = %d, want 1", got)
	}
}

func TestFrontendClientExpiryUsesLocalDateTime(t *testing.T) {
	indexContent, err := renderedIndex(t)
	if err != nil {
		t.Fatalf("read index.html: %v", err)
	}
	app := readFrontendJavaScript(t)
	index := string(indexContent)
	section := func(index, startMarker, endMarker string) string {
		start := strings.Index(index, startMarker)
		if start == -1 {
			t.Fatalf("expiry form marker not found: %s", startMarker)
		}
		end := strings.Index(index[start:], endMarker)
		if end == -1 {
			t.Fatalf("expiry form marker not found: %s", endMarker)
		}
		return index[start : start+end]
	}
	quickCreate := section(index, `<div v-if="showQuickPeerCreate"`, `<div v-if="peerDelete"`)
	peerEdit := section(readEmbedded(t, "templates/modals/peers.html"), `<div v-if="showPeerEditModal && peerEditForm._peer"`, `<!-- Delete Dialog -->`)

	for name, form := range map[string]string{
		"New Client":  quickCreate,
		"Edit Client": peerEdit,
	} {
		if got := strings.Count(form, `type="datetime-local" step="60"`); got != 1 {
			t.Errorf("%s datetime-local inputs = %d, want 1", name, got)
		}
		if !strings.Contains(form, "Expiry date and time") {
			t.Errorf("%s does not label the expiry time", name)
		}
	}
	if strings.Contains(quickCreate, `v-model="peerCreateExpiredDate" type="date"`) {
		t.Error("New Client still contains a date-only expiry input")
	}
	if strings.Contains(peerEdit, `v-model="peerEditForm.expiredAt" type="date"`) {
		t.Error("Edit Client still contains a date-only expiry input")
	}

	for _, expected := range []string{
		"expiryDateTimeToUTC(value)",
		"expiryDateTimeForInput(value)",
		"expiredAt: expiredAt || undefined",
		"expiredAt: this.expiryDateTimeForInput(peer.expiredAt)",
		"updates.expiredAt = expiredAt",
		"Invalid expiry date and time",
	} {
		if !strings.Contains(app, expected) {
			t.Errorf("client expiry implementation does not contain %q", expected)
		}
	}
}

func TestDashboardEntityRowsAreReadOnly(t *testing.T) {
	indexContent, err := renderedIndex(t)
	if err != nil {
		t.Fatalf("read index.html: %v", err)
	}
	app := readFrontendJavaScript(t)
	index := string(indexContent)
	dashboardSection := func(startMarker, endMarker string) string {
		start := strings.Index(index, startMarker)
		if start == -1 {
			t.Fatalf("dashboard marker not found: %s", startMarker)
		}
		end := strings.Index(index[start:], endMarker)
		if end == -1 {
			t.Fatalf("dashboard marker not found: %s", endMarker)
		}
		return index[start : start+end]
	}
	interfaces := dashboardSection(`v-else-if="w.type === 'interfaces'"`, `v-else-if="w.type === 'traffic'"`)
	peers := dashboardSection(`v-else-if="w.type === 'peers'"`, `v-else-if="w.type === 'monitoring'"`)

	for _, obsolete := range []string{
		"dashToggleInterface(iface)",
		"dashOpenAddPeer(iface)",
	} {
		if strings.Contains(app, obsolete) || strings.Contains(index, obsolete) {
			t.Errorf("dashboard still contains entity action %q", obsolete)
		}
	}
	for _, obsolete := range []string{
		"startTunnelInterface(iface)",
		"stopTunnelInterface(iface)",
		"openInterfaceEdit(iface)",
		"cursor:pointer",
	} {
		if strings.Contains(interfaces, obsolete) {
			t.Errorf("dashboard interfaces row still contains action %q", obsolete)
		}
	}
	for _, obsolete := range []string{
		"disablePeer(peer)",
		"enablePeer(peer)",
		"peerQrUrl(peer.interfaceId, peer.id)",
		"downloadPeerConfig(peer)",
		"showPeerOneTimeLink(peer)",
		"openPeerEdit(peer)",
		"peerDelete = peer",
	} {
		if strings.Contains(peers, obsolete) {
			t.Errorf("dashboard peers row still contains action %q", obsolete)
		}
	}

	for _, expected := range []string{
		`<span :title="iface.enabled ? 'Up' : 'Down'"`,
		`class="dash-peers-toolbar"`,
		`class="dash-peers-select"`,
		`class="dash-peers-view-action"`,
		`:title="iface.enabled ? 'Up' : 'Down'"`,
	} {
		if !strings.Contains(index, expected) {
			t.Errorf("read-only dashboard does not contain %q", expected)
		}
	}
	if got := strings.Count(index, `class="dash-peers-view-action"`); got != 1 {
		t.Errorf("dashboard peers view action count = %d, want 1", got)
	}
	if strings.Contains(peers, "peerEffectiveRate(peer)") {
		t.Error("dashboard peers still contains the rate-limit badge")
	}

	cssContent, err := assets.ReadFile("www/css/app.css")
	if err != nil {
		t.Fatalf("read app.css: %v", err)
	}
	css := string(cssContent)
	for _, expected := range []string{
		`.dash-peers-panel {`,
		`overflow: hidden;`,
		`.dash-peers-toolbar {`,
		`flex-wrap: wrap;`,
		`.dash-peers-select {`,
		`min-width: 0 !important;`,
		`.dash-peers-view-action.is-dirty {`,
	} {
		if !strings.Contains(css, expected) {
			t.Errorf("dashboard peers responsive CSS does not contain %q", expected)
		}
	}
}

func TestFrontendExposesAllAmneziaTemplateVersions(t *testing.T) {
	indexContent, err := renderedIndex(t)
	if err != nil {
		t.Fatal(err)
	}
	app, index := readFrontendJavaScript(t), string(indexContent)
	for _, expected := range []string{"protocol: 'amneziawg-3.1'", "protocolVersion: '3.1'", "headerProtectionKey", "awg3Supported"} {
		if !strings.Contains(app, expected) {
			t.Errorf("app.js does not contain %q", expected)
		}
	}
	for _, expected := range []string{"Amnezia Templates", "Use predefined templates or create your own. Supported up to version AWG 3.1", "New template", `value="1.0"`, "AWG 1.0", "AWG 2.0", "AWG 3.1", "HeaderProtectionKey", `value="amneziawg-3.1"`} {
		if !strings.Contains(index, expected) {
			t.Errorf("index.html does not contain %q", expected)
		}
	}
	for _, unexpected := range []string{"AWG3 Templates", "New AWG 3.1 Template", "Legacy AWG 2.0", "legacy AWG 2.0"} {
		if strings.Contains(index, unexpected) {
			t.Errorf("index.html still contains %q", unexpected)
		}
	}
}

func TestFrontendLoginAndLayoutRegressions(t *testing.T) {
	indexContent, err := renderedIndex(t)
	if err != nil {
		t.Fatalf("read index.html: %v", err)
	}
	app, index := readFrontendJavaScript(t), string(indexContent)

	for _, expected := range []string{
		`id="login-form"`,
		`autocomplete="username"`,
		`autocomplete="current-password"`,
		`v-model="password"`,
		`id="totp-form"`,
		`v-model="totpCode" @input="onTOTPInput"`,
		`@submit.prevent="loginStep2"`,
		`autocomplete="one-time-code"`,
		`maxlength="6" placeholder="000000"`,
		`class="app-nav-menu"`,
		`class="app-nav-footer"`,
		`class="flex app-shell"`,
		`flex flex-col app-nav`,
		`class="flex-grow app-main"`,
		`class="mobile-app-header"`,
		`aria-controls="app-navigation"`,
		`class="mobile-nav-backdrop"`,
		`class="app-layout"`,
		`class="app-screen"`,
		".mobile-nav-open > .app-layout {\n      transform: translateX(var(--mobile-nav-width));",
		".app-nav {\n      position: absolute;\n      inset: 0 100% 0 auto;",
		`@click="toggleMobileNav()"`,
		`class="app-main-content" :inert="mobileNavOpen"`,
		`:inert="isCompactViewport && !mobileNavOpen"`,
		`navigator.standalone === true`,
		`window.matchMedia('(display-mode: standalone)').matches`,
		`classList.toggle('pwa-standalone', standalone);`,
		`class="app-root"`,
		`html, body, #app, .app-root, .app-shell`,
		`html.pwa-standalone .app-root`,
		"html.pwa-standalone .app-shell {\n    position: fixed;",
		"height: 100vh;\n    min-height: 100vh;\n    max-height: 100vh;",
		`calc(24px + env(safe-area-inset-bottom))`,
		`calc(12px + env(safe-area-inset-bottom))`,
		`awg-generator-panel`,
		`awg-generator-footer`,
		`class="firewall-toolbar section-toolbar-actions"`,
		`class="section-toolbar"`,
		`#app .section-toolbar :is(.section-toolbar-controls, .section-toolbar-tabs) button {`,
		"block-size: 32px;\n    min-block-size: 32px;\n    padding: 0 12px;",
		`.app-main.section-layout { display: flex; flex-direction: column; overflow: hidden; }`,
		`<meta name="color-scheme" content="light dark">`,
		`window.applyCascadeTheme = (theme, mediaQuery = systemScheme) => {`,
		`root.style.colorScheme = dark ? 'dark' : 'light';`,
		`root.style.setProperty('--browser-chrome-color', chromeColor);`,
		`statusBar.setAttribute('content', dark ? 'black-translucent' : 'default');`,
		`background-color: var(--browser-chrome-color, #eef0f3) !important;`,
		`window.applyCascadeTheme(selectedTheme, systemScheme);`,
	} {
		if !strings.Contains(index, expected) {
			t.Errorf("index.html does not contain %q", expected)
		}
	}
	if strings.Contains(index, "mobile-nav-close") {
		t.Error("rendered layout still contains a separate mobile navigation close button")
	}
	if strings.Contains(index, "#app > div") {
		t.Error("root layout styles still target every direct child of #app")
	}
	for _, expected := range []string{
		`if (session.authenticated && !this.showFirstRunSetup) this.startSessionData();`,
		`this.showToast(e.message || 'Failed to load port forwarding rules', 'error')`,
		`username: '',          // login form username field`,
		`if (usernameInput) this.username = usernameInput.value.trim();`,
		`if (passwordInput) this.password = passwordInput.value;`,
		`if (!/^\d{6}$/.test(this.totpCode) || this.authenticating) return;`,
		`mobileNavOpen: false`,
		`handleCompactViewportChange(event)`,
		`window.applyCascadeTheme(theme, this.prefersDarkScheme);`,
		`this.prefersDarkScheme.addEventListener('change', this.handlePrefersChange);`,
		`this.prefersDarkScheme.addListener(this.handlePrefersChange);`,
		`this.prefersDarkScheme.removeEventListener('change', this.handlePrefersChange);`,
		`this.prefersDarkScheme.removeListener(this.handlePrefersChange);`,
		`if (this.uiTheme === 'auto')`,
		`breakpoints: [{ w: 1023, c: 1, layout: 'list' }]`,
		`this._dashSaveEnabled = false;`,
		`if (this.activePage === 'dashboard') {`,
		`this.loadDashboard();`,
		`el.className = 'grid-stack';`,
		`item.setAttribute('gs-w', widget.w);`,
		`item.setAttribute('gs-h', widget.h);`,
		`this._dashSaveEnabled && !this.isCompactViewport`,
	} {
		if !strings.Contains(app, expected) {
			t.Errorf("app.js does not contain %q", expected)
		}
	}
	if strings.Contains(app, "this.showToast('error',") || strings.Contains(app, "this.showToast('success',") {
		t.Error("app.js contains a showToast call with reversed message/type arguments")
	}
	if strings.Contains(index, `id="totp-username"`) {
		t.Error("OTP form contains a username field that may trigger Safari credential autofill")
	}
	if strings.Contains(index, `id="totp-form" name="totp" method="post" autocomplete="off"`) {
		t.Error("OTP form disables autocomplete and may suppress one-time-code suggestions")
	}
	if strings.Contains(app, `username: this.username || 'admin'`) {
		t.Error("login still falls back to the admin username")
	}
	loginStepStart := strings.Index(app, "async loginStep2()")
	if loginStepStart < 0 {
		t.Fatal("loginStep2 implementation start not found")
	}
	loginStepEnd := strings.Index(app[loginStepStart:], "// Called after a successful full authentication")
	if loginStepEnd < 0 {
		t.Fatal("loginStep2 implementation boundaries not found")
	}
	loginStep := app[loginStepStart : loginStepStart+loginStepEnd]
	if strings.Contains(loginStep, "this.totpRequired = false;") {
		t.Error("loginStep2 returns to the password form before session confirmation")
	}
	catchStart := strings.Index(loginStep, "} catch (err) {")
	if catchStart < 0 {
		t.Fatal("loginStep2 catch block not found")
	}
	if strings.Contains(loginStep[catchStart:], "this.totpCode = '';") {
		t.Error("loginStep2 clears the TOTP code after a failed verification")
	}
	for _, unexpected := range []string{
		`blurActiveAuthInput()`,
		`this.totpCode.length !== 6`,
		`focusTOTPInput()`,
		`ref="totpCodeInput"`,
	} {
		if strings.Contains(app, unexpected) || strings.Contains(index, unexpected) {
			t.Errorf("frontend still contains reverted TOTP behavior %q", unexpected)
		}
	}
	for _, unexpected := range []string{
		"scheduleLoginAfterAutofill",
		"onPasswordAutofill",
		"cascade-autofill-detected",
		"setTimeout(() => this.loginStep2()",
	} {
		if strings.Contains(app, unexpected) || strings.Contains(index, unexpected) {
			t.Errorf("frontend still contains automatic Safari submission hook %q", unexpected)
		}
	}
}

func TestFrontendFirstRunUsesLoginDesign(t *testing.T) {
	content, err := renderedIndex(t)
	if err != nil {
		t.Fatalf("read index.html: %v", err)
	}
	index := string(content)
	start := strings.Index(index, `class="auth-screen first-run-screen"`)
	end := strings.Index(index[start:], `<div v-else-if="authenticated === true"`)
	if start < 0 || end < 0 {
		t.Fatal("first-run setup section not found")
	}
	firstRunEnd := start + end
	firstRun := index[start:firstRunEnd]

	for _, expected := range []string{
		`class="auth-screen first-run-screen"`,
		`<form id="first-run-form" name="first-run" @submit.prevent="createFirstUser()"`,
		`class="shadow-xl bg-white dark:bg-neutral-800 auth-card"`,
		`class="auth-brand"`,
		`src="./img/cascade_favicon.svg" class="auth-brand-mark"`,
		`id="setup-title" class="auth-title"`,
		`class="auth-subtitle"`,
		`type="submit" :disabled="firstRunSaving || restorePreviewLoading || systemRestoring" class="auth-primary"`,
		`aria-label="Creating account"`,
		`class="auth-divider"`,
		`ref="firstRunRestoreInput" type="file" class="hidden"`,
		`accept=".tar.gz,.gz,.enc"`,
		`type="button" class="auth-secondary"`,
		`Restore from Backup`,
	} {
		if !strings.Contains(firstRun, expected) {
			t.Errorf("first-run setup does not contain shared auth design %q", expected)
		}
	}
	if got := strings.Count(firstRun, `class="auth-field"`); got != 3 {
		t.Errorf("first-run auth field count = %d, want 3", got)
	}
	for _, obsolete := range []string{`role="dialog"`, `shadow-2xl`, `bg-purple-600`, `<svg width="28"`} {
		if strings.Contains(firstRun, obsolete) {
			t.Errorf("first-run setup still contains obsolete design %q", obsolete)
		}
	}

	sharedStart := strings.Index(index, `v-if="showRestorePasswordModal"`)
	sharedEnd := strings.Index(index, `v-if="showTOTPDisableModal"`)
	if sharedStart < 0 || sharedEnd <= sharedStart || sharedStart <= firstRunEnd {
		t.Fatal("shared restore modals are not rendered outside the first-run/main application branches")
	}
	shared := index[sharedStart:sharedEnd]
	for _, expected := range []string{
		`v-if="showRestorePasswordModal"`,
		`v-if="showRestorePreviewModal"`,
		`@click.self="cancelRestoreFlow()"`,
		`v-if="showFirstRunSetup"`,
		`Sign in with an administrator account from the backup after restart.`,
	} {
		if !strings.Contains(shared, expected) {
			t.Errorf("shared first-run restore flow does not contain %q", expected)
		}
	}
	settingsStart := strings.Index(index, `key="page-settings"`)
	apiTokensStart := strings.Index(index, `<p class="text-xl font-medium dark:text-neutral-200">API Tokens</p>`)
	if settingsStart < 0 || apiTokensStart <= settingsStart {
		t.Fatal("Settings section boundaries not found")
	}
	settingsRestoreArea := index[settingsStart:apiTokensStart]
	for _, duplicated := range []string{`v-if="showRestorePasswordModal"`, `v-if="showRestorePreviewModal"`} {
		if strings.Contains(settingsRestoreArea, duplicated) {
			t.Errorf("Settings still contains duplicated restore modal %q", duplicated)
		}
	}
}

func TestFrontendFirstRunRestoreKeepsEncryptedPasswordUntilApply(t *testing.T) {
	app := readFrontendJavaScript(t)
	for _, expected := range []string{
		`cancelRestoreFlow() {`,
		`const previewReady = await this._startRestorePreview(this.restoreFile, this.restorePassword);`,
		`if (previewReady) this.showRestorePasswordModal = false;`,
		`return true;`,
		`return false;`,
		`const password = this.restorePassword || '';`,
	} {
		if !strings.Contains(app, expected) {
			t.Errorf("encrypted first-run restore flow does not contain %q", expected)
		}
	}
	obsolete := `await this._startRestorePreview(this.restoreFile, this.restorePassword);\n      this.restorePassword = '';`
	if strings.Contains(app, obsolete) {
		t.Error("encrypted restore password is still cleared before apply")
	}
}

func TestPWAAssets(t *testing.T) {
	manifestContent, err := assets.ReadFile("www/manifest.json")
	if err != nil {
		t.Fatalf("read manifest.json: %v", err)
	}

	var manifest struct {
		ID              string `json:"id"`
		Name            string `json:"name"`
		ShortName       string `json:"short_name"`
		Description     string `json:"description"`
		StartURL        string `json:"start_url"`
		Scope           string `json:"scope"`
		Display         string `json:"display"`
		BackgroundColor string `json:"background_color"`
		ThemeColor      string `json:"theme_color"`
		Icons           []struct {
			Src     string `json:"src"`
			Sizes   string `json:"sizes"`
			Type    string `json:"type"`
			Purpose string `json:"purpose"`
		} `json:"icons"`
	}
	if err := json.Unmarshal(manifestContent, &manifest); err != nil {
		t.Fatalf("decode manifest.json: %v", err)
	}
	if manifest.ID != "." || manifest.StartURL != "." || manifest.Scope != "." {
		t.Fatalf("manifest paths must remain relative to the hidden admin path: %+v", manifest)
	}
	if manifest.Name != "Cascade" || manifest.ShortName != "Cascade" || manifest.Description == "" || manifest.Display != "standalone" {
		t.Fatalf("unexpected PWA identity: %+v", manifest)
	}
	if manifest.BackgroundColor != "#1c1c1e" || manifest.ThemeColor != "#2c2c2e" {
		t.Fatalf("unexpected PWA colors: %+v", manifest)
	}

	wantIcons := map[string]string{
		"www/img/pwa-icon-192.png": "192x192",
		"www/img/pwa-icon-512.png": "512x512",
	}
	for assetPath, wantSize := range wantIcons {
		content, err := assets.ReadFile(assetPath)
		if err != nil {
			t.Fatalf("read %s: %v", assetPath, err)
		}
		config, err := png.DecodeConfig(bytes.NewReader(content))
		if err != nil {
			t.Fatalf("decode %s: %v", assetPath, err)
		}
		if config.Width != config.Height || wantSize != strings.Join([]string{
			strconv.Itoa(config.Width),
			strconv.Itoa(config.Height),
		}, "x") {
			t.Fatalf("%s has dimensions %dx%d, want %s", assetPath, config.Width, config.Height, wantSize)
		}
	}

	if len(manifest.Icons) != 2 {
		t.Fatalf("manifest has %d icons, want 2", len(manifest.Icons))
	}
	for _, icon := range manifest.Icons {
		if icon.Type != "image/png" || icon.Purpose != "any maskable" {
			t.Fatalf("unexpected manifest icon: %+v", icon)
		}
		if wantIcons["www/"+icon.Src] != icon.Sizes {
			t.Fatalf("manifest icon does not match an embedded asset: %+v", icon)
		}
	}

	touchIcon, err := assets.ReadFile("www/img/apple-touch-icon.png")
	if err != nil {
		t.Fatalf("read apple touch icon: %v", err)
	}
	touchConfig, err := png.DecodeConfig(bytes.NewReader(touchIcon))
	if err != nil {
		t.Fatalf("decode apple touch icon: %v", err)
	}
	if touchConfig.Width != 180 || touchConfig.Height != 180 {
		t.Fatalf("apple touch icon has dimensions %dx%d, want 180x180", touchConfig.Width, touchConfig.Height)
	}
}

func TestFrontendPWAIntegration(t *testing.T) {
	index, err := RenderIndex()
	if err != nil {
		t.Fatalf("render frontend index: %v", err)
	}
	for _, expected := range []string{
		`<link rel="manifest" href="./manifest.json">`,
		`<meta name="theme-color" content="#2c2c2e">`,
		`<link rel="apple-touch-icon" sizes="180x180" href="./img/apple-touch-icon.png">`,
		`<script src="./js/pwa.js"></script>`,
	} {
		if !strings.Contains(string(index), expected) {
			t.Errorf("rendered frontend does not contain PWA integration %q", expected)
		}
	}

	for _, assetPath := range []string{
		"www/manifest.json",
		"www/sw.js",
		"www/js/pwa.js",
		"www/img/pwa-icon-192.png",
		"www/img/pwa-icon-512.png",
		"www/img/apple-touch-icon.png",
	} {
		content, err := assets.ReadFile(assetPath)
		if err != nil {
			t.Fatalf("read embedded PWA asset %s: %v", assetPath, err)
		}
		if len(content) == 0 {
			t.Errorf("embedded PWA asset %s is empty", assetPath)
		}
	}

	fileSystem := FS()
	for _, route := range []string{
		"/manifest.json",
		"/sw.js",
		"/js/pwa.js",
		"/img/pwa-icon-192.png",
		"/img/pwa-icon-512.png",
		"/img/apple-touch-icon.png",
	} {
		file, err := fileSystem.Open(route)
		if err != nil {
			t.Fatalf("open embedded PWA route %s: %v", route, err)
		}
		_ = file.Close()
	}

	sw, err := assets.ReadFile("www/sw.js")
	if err != nil {
		t.Fatalf("read sw.js: %v", err)
	}
	swSource := string(sw)
	for _, expected := range []string{
		"const CACHE_VERSION = 'cascade-static-v3';",
		"request.mode === 'navigate'",
		"isDynamicPath(url.pathname)",
		"caches.delete(key)",
	} {
		if !strings.Contains(swSource, expected) {
			t.Errorf("Service Worker does not contain expected behavior %q", expected)
		}
	}
	for _, forbidden := range []string{
		"cache.put(event.request",
		"cache.put(request) // API",
		"caches.match(event.request) // API",
	} {
		if strings.Contains(swSource, forbidden) {
			t.Errorf("Service Worker contains a potentially dynamic-cache pattern %q", forbidden)
		}
	}
}

// Stage 2 domain-alias UI: the Domain type, its runtime panel, the manual refresh
// action and the per-rule "apply to local traffic" toggle must all be reachable,
// and the existing alias types must keep working exactly as before.
func TestFrontendDomainAliasUI(t *testing.T) {
	indexContent, err := renderedIndex(t)
	if err != nil {
		t.Fatalf("read index.html: %v", err)
	}
	index := string(indexContent)
	app := readFrontendJavaScript(t)

	for _, expected := range []string{
		`<option value="domain">`,
		`v-if="aliasCreate.type === 'domain'"`,
		`v-if="aliasEdit.type === 'domain'"`,
		"Domains (one per line)",
		"refreshDomainAlias(alias)",
		"domainStatusLabel(alias)",
		"domainStatus || {}).ipv4Count",
		"domainStatus || {}).ipv6Count",
		"v-model=\"firewallCreate.applyToLocal\"",
		"v-model=\"firewallEdit.applyToLocal\"",
	} {
		if !strings.Contains(index, expected) {
			t.Errorf("index.html does not contain %q", expected)
		}
	}

	// api.js is not part of the app.js bundle the helper builds.
	api := readEmbedded(t, "www/js/api.js")
	for _, expected := range []string{
		"async refreshAlias({ id })",
		"/aliases/${id}/refresh",
	} {
		if !strings.Contains(api, expected) {
			t.Errorf("api.js does not contain %q", expected)
		}
	}

	for _, expected := range []string{
		"domainStatusLabel(alias)",
		"toggleDomainDetails(alias)",
		"applyToLocal:      Boolean(form.applyToLocal)",
		"aliasDomainOpenId",
		"aliasRefreshingId",
	} {
		if !strings.Contains(app, expected) {
			t.Errorf("app.js does not contain %q", expected)
		}
	}

	// Suffixes require clients to use the tunnel DNS service.
	if !strings.Contains(index, "Use Cascade DNS") || !strings.Contains(index, "*.example.com") {
		t.Error("the domain alias form must explain suffix learning through Cascade DNS")
	}

	// Regression: every pre-existing alias type is still offered and still edits
	// through its own branch.
	for _, typ := range []string{"host", "network", "ipset", "client-group", "group", "port", "port-group"} {
		if !strings.Contains(index, `<option value="`+typ+`"`) {
			t.Errorf("alias type %q is no longer offered in the create form", typ)
		}
	}
	// Domain aliases are address-shaped, so they must remain selectable wherever a
	// firewall rule takes an address alias (the selector excludes port types only).
	if !strings.Contains(index, `aliases.filter(x => x.type !== 'port' && x.type !== 'port-group')`) {
		t.Error("firewall rule alias selectors no longer use the shared address-alias filter")
	}
}

func TestDashboardElasticRangeStaysOutsideGridStack(t *testing.T) {
	legacy, err := renderedIndex(t)
	if err != nil {
		t.Fatal(err)
	}
	index := string(legacy)
	page, err := os.ReadFile("src/pages/DashboardPage.vue")
	if err != nil {
		t.Fatal(err)
	}
	if !regexp.MustCompile(`class="dashboard-grid-surface">\s*<div class="grid-stack" id="dashboard-grid"`).Match(page) {
		t.Fatal("compiled Dashboard lost its elastic scroll surface")
	}
	wrapper := regexp.MustCompile(`(?s)<div v-else-if="dashLayoutState === 'ready'" class="dashboard-grid-surface">\s*(?:<!--[^>]*-->\s*)?<div class="grid-stack" id="dashboard-grid">`)
	if !wrapper.MatchString(index) {
		t.Fatal("dashboard grid is not inside its dedicated elastic scroll surface")
	}
	if !strings.Contains(index, `.dashboard-grid-surface { min-height: calc(100% + 1px); }`) {
		t.Error("dashboard elastic scroll surface lost its minimum range")
	}
	if !strings.Contains(index, `.dashboard-grid-surface > .grid-stack { min-height: 0; }`) {
		t.Error("GridStack must have a numeric minimum height")
	}
	for _, block := range regexp.MustCompile(`([^{}]+)\{([^{}]*)\}`).FindAllStringSubmatch(index, -1) {
		if strings.Contains(block[1], ".grid-stack") && regexp.MustCompile(`min-height\s*:\s*(?:calc\(|[^;]*%)`).MatchString(block[2]) {
			t.Errorf("GridStack cannot parse a computed percentage/calc minimum height: %s", block[0])
		}
	}
}

func TestLegacyDashboardKeepsWidgetBodyChain(t *testing.T) {
	page, err := renderedIndex(t)
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{
		`<template v-if="w.type === 'server-info'">`,
		`<template v-else-if="w.type === 'nat'">`,
		`<template v-else-if="w.type === 'peers'">`,
		`<template v-else-if="w.type === 'monitoring'">`,
		`<div v-if="metricsConfigWidget"`,
		`src="./js/vendor/vue-apexcharts.min.js"`,
	} {
		if !bytes.Contains(page, []byte(want)) {
			t.Errorf("legacy Dashboard is missing %s", want)
		}
	}
}

func TestNativeSelectsUseSharedContentSizing(t *testing.T) {
	legacy, err := renderedIndex(t)
	if err != nil {
		t.Fatal(err)
	}
	dashboard, err := os.ReadFile("src/pages/DashboardPage.vue")
	if err != nil {
		t.Fatal(err)
	}
	pattern := regexp.MustCompile(`<select\b[^>]*>`)
	for _, source := range []string{string(legacy), string(dashboard)} {
		selects := pattern.FindAllString(source, -1)
		if len(selects) == 0 {
			t.Fatal("expected native selects")
		}
		for _, selectTag := range selects {
			if strings.Contains(selectTag, `class="nav-server-select" aria-label="Server"`) {
				// The sidebar picker fills the available width.
				continue
			}
			if !strings.Contains(selectTag, "v-content-select") {
				t.Errorf("select missing shared sizing directive: %s", selectTag)
			}
		}
		if strings.Contains(source, "v-modal-select") {
			t.Error("modal-only sizing directive is still used")
		}
	}
}
