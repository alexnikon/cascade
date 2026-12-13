# Cascade frontend migration

The reference frontend is commit `8e53694`. The target is Vue 3 Single-File Components, Vite, JavaScript, Tailwind 4, English UI text, and a Go binary that embeds the frontend. The required Docker target is `linux/amd64`.

## Current build

Cascade uses a single Vue 3 entry built by Vite. Go embeds the generated manifest and assets from `internal/frontend/www/build` and renders the shared shell. Section and dialog components still load on demand.

Vite generates Tailwind 4 CSS, and Dashboard loads GridStack and uPlot on demand. The standalone API guide uses its vendored Marked bundle. Versions are recorded in the [frontend dependency manifest](../internal/frontend/package.json) and [third-party notices](../THIRD_PARTY_NOTICES.md).

Docker and CI build the frontend automatically. To run a local Go binary with the web UI, build the assets before compiling the binary.

```sh
npm ci --prefix internal/frontend
npm run --prefix internal/frontend build
go build ./cmd/cascade
```

The build manifest is required to serve the web UI. Go package tests can run without generated frontend assets. The Vue 2 compatibility runtime and the duplicate Go views and dialogs were removed.

The stage notes below record the state at each milestone. References to the direct Go fallback, legacy templates, and earlier dependencies describe intermediate builds.

## Stage 2 implementation

The Docker and CI builds now compile the frontend before Go runs. Vite writes hashed assets and a manifest to `internal/frontend/www/build` during migration. Go selects the compiled entry when the manifest is embedded. A direct Go build from a clean checkout still serves the legacy Vue runtime. To exercise the compiled frontend in a direct Go build, run `npm ci --prefix internal/frontend` and `npm run --prefix internal/frontend build` before `go build ./cmd/cascade`.

`src/AppShell.vue` owns the outer layout and mobile backdrop. The existing sidebar and pages render in its slots through the compatibility runtime, which keeps the existing component references and section state available while sections move to SFCs. The compiled entry bundles GridStack locally. The service worker includes the hashed build assets in its existing static-only cache policy. User-facing text and date formatting now use English directly.

## Stage 3 implementation

`src/components/AppSidebar.vue` owns the menu, server selector, theme control, and footer. The shared app state still owns navigation, remote selection, and session actions. The sidebar exposes its navigation element so the shell can preserve keyboard focus in the mobile menu. Go supplies the embedded logos to both frontend entries.

`src/pages/DiagnosticsPage.vue` is the first migrated section and loads when Diagnostics opens. The component binds its form values to the existing app state and sends start, stop, and clear actions to the existing diagnostic methods. The API contract and stream lifecycle stay with those methods. The Go templates for the sidebar and Diagnostics continue to serve the direct Go build fallback during migration.

## Stage 4 implementation

`src/components/SectionToolbar.vue` owns the shared section heading, mobile menu button, and slots for actions and tabs. Both entries share the existing action and tab fragments during migration. Wizard headers keep their compact layout. Mobile navigation restores focus to the button owned by the active header.

`src/pages/NatPage.vue` loads when NAT opens. It owns the Outbound NAT and Port Forwarding views and their create and edit dialogs. The existing NAT methods still manage form data, validation, API requests, and rule ordering. The Go NAT template serves the direct Go build fallback.

Keep Tailwind 4 and chart-engine changes separate from the runtime cutover. Remove the compatibility runtime and the legacy direct-build entry after the remaining templates and Vue 2 APIs have moved.

## Stage 5 implementation

`src/pages/FirewallPage.vue` loads on demand and owns the rules table, separators, default policy control, and the rule and separator dialogs. Create and edit use the same rule form. The component attaches Sortable to the mounted rules table and destroys it when the table leaves the DOM. The shared app methods still own writes, rule order, pending state, and Apply and Discard.

The legacy Firewall Aliases and Routing templates now call methods with public Vue names. The Firewall Aliases page continues to use its existing Go templates.

## Stage 6 implementation

`src/pages/FirewallAliasesPage.vue` loads on demand and owns the alias list and resolver details. Create and edit share `src/pages/firewall/AliasDialog.vue`. The same app state still opens the editor from a rule or NAT alias badge and handles validation, writes, uploads, DNS refresh, and generation status. The country picker keeps its search state inside the active dialog. The direct Go build continues to render the Go template.

## Stage 7 implementation

`src/pages/RoutingPage.vue` loads on demand and owns the Route Lookup form, kernel route table, and static route list. The shared toolbar still owns tab navigation. Create and edit share `src/pages/routing/StaticRouteDialog.vue`, with the existing manual IP, gateway, and gateway group options. The existing routing methods still handle API calls and field semantics such as clearing a route description. The direct Go build continues to render the Go template.

## Stage 8 implementation

`src/pages/GatewaysPage.vue` loads on demand and renders gateway status and group membership. Create and edit share a gateway dialog and a group dialog. Existing app methods still fetch and save monitor settings, toggle Admin Down, poll statuses, and update gateway and group data shared with Routing and Firewall Rules. The group list orders tiers numerically. The direct Go build continues to render the Go template.

## Stage 8.1 implementation

The migrated pages retry a failed module load once. If the page still fails to load, it offers a full reload to fetch the current build. Reload requires confirmation because the current tab may contain unsaved work.

## Stage 9.1 implementation

DashboardPage loads GridStack and its styles on demand. A post-render watcher adopts the grid when both the component and layout are ready. WidgetCard provides the common header, text scale and removal controls. Scoped slots keep widget bodies and specialized actions shared with the direct Go entry during migration. Compact view preserves desktop geometry. New widgets start below the existing rows.

## Stage 9.2 implementation

Server Info, Gateways, Peers Summary, Interfaces, Traffic, and NAT render in Dashboard's lazy Vue 3 module. The widgets use the shared data and actions. The Interfaces widget aggregates transfer counters in one pass over peers, and the Traffic widget computes both totals together. Gateway and NAT status dots are keyboard-operable buttons. The direct Go entry still renders the original widgets.

## Stage 9.3 implementation

PeersWidget renders the read-only peer list and the per-widget filter and sort controls. It caches the filtered list between changes to its inputs. DashboardPage owns the Save and Reset action. Both frontend entries use the same filter, sort, and layout persistence methods. Grid layout saves respond only to change events emitted by GridStack itself.

## Stage 9.4 implementation

DashboardPage owns the Monitoring controls and the Configure Graphs dialog. Monitoring loads the bundled ApexCharts engine when the first chart is displayed. Each chart updates its own series and options and releases the chart instance when it leaves the Dashboard. Both frontend entries share chart options, history queries, and layout persistence.

## Stage 9.5 implementation

Dashboard cancels its metrics requests when the tab becomes hidden, the page changes, or the active server changes. The visible Dashboard shares one history request per metric and period across widgets and leaves chart series intact when samples are unchanged. On return, server history fills the five-minute window alongside any browser samples. History requests pause while persistence is disabled. Live charts still show gaps where samples are unavailable.

## Stage 9.6 stabilization

Dashboard rebuilds the grid from the current layout when crossing the compact breakpoint, without reloading the saved layout. Reset restores the default chart period and peer view immediately, and an earlier layout read cannot undo the reset. Removing a widget releases its cached state and stops observing its size.

## Stage 10 authentication

The Vite entry renders first-run setup, password sign-in, and verification in Vue 3 components. The forms keep the existing field names, autocomplete hints, and backup restore entry. Both frontend entries share session startup. The app also resumes a pending verification step after a reload and offers a retry if the initial session request fails. Dashboard and other section data load after the server confirms an authenticated account.

## Remote Servers implementation

Remote Servers and its Add, Edit, and Speed Test dialogs use separate Vue 3 components. Remote selection, credential handling, and request routing continue to use the shared application state and existing APIs. The direct Go build retains the legacy templates.

## Interfaces implementation

The Interfaces list and create, edit, import, and export dialogs load as Vue 3 components. Shared peer row controls serve the all-peers and per-interface views. The direct Go entry retains the legacy markup, and both entries use the same interface and peer APIs.

## Settings implementation

The Settings page and the shared user, token, and backup restore dialogs are Vue 3 components. Settings keeps the existing cards, ordering, forms, and server-side permission checks.

## Wizard implementation

Add Cascade Uplink and Cascade S2S load as separate Vue 3 pages. Both keep their existing steps, validation requests, and final actions.

## Component map

| Current files under `internal/frontend` | Destination and behavior to preserve |
| --- | --- |
| `templates/base.html`, `www/js/app.js`, `navigation.js` | Vite `index.html`, `src/main.js`, `App.vue`, and shell state. Keep menu order, active section IDs, remote selection, theme, and the existing navigation behavior. Split root state by feature as it moves. |
| `templates/components/header.html`, `sidebar.html`, `notifications.html`, `firewall-*.html` | Shell components for the header, sidebar, notifications, and firewall controls. Keep shared toolbar behavior and mobile navigation. |
| `templates/components/auth.html`, `auth.js` | Setup, login, and TOTP components with shared session state. Preserve bootstrap restore, session expiry, and authentication before section startup. |
| `views/dashboard.html`, `dashboard.js`, `modals/monitoring.html`, `poller.js` | Dashboard page, chart settings, and widget components backed by a shared feed. Keep stored layout format, widget IDs, history queries, and foreground refresh behavior. |
| `views/interfaces.html`, `modals/peers.html`, `interfaces.js`, `peers.js`, `awg-generator.js` | Interfaces page, peer list and controls, configuration and import/export dialogs. Preserve explicit overrides and API payloads. |
| `views/firewall.html`, `views/firewall-aliases.html`, `modals/firewall.html`, `modals/separator.html`, `firewall.js`, `aliases.js` | Firewall and Aliases pages, shared row controls, and dialogs above the active list. Scope Sortable to the owning component and release it on unmount. |
| `views/gateways.html`, `routing.html`, `nat.html`, `diagnostics.html`, `wizards.html` and matching JS | Separate feature pages loaded on demand. Keep server-side validation, pending states, rule ordering, and wizard step state. |
| `views/settings.html`, `remotes.html`, `modals/global.html`, `settings.js`, `backup.js` | Settings and Remotes pages with dedicated editing and backup dialogs. Preserve remote trust prompts and switching behavior. |
| `api.js`, `utils.js`, `select-width.js`, `notifications.js` | Shared services and utilities. Keep request origin and authentication handling, stale-response guards, dropdown width, and notification behavior. |
| `i18n.js`, Vue I18n, language preference | Use the existing English strings in component templates and helpers. Remove locale registration, preference handling, translation calls, and time formatting's locale dependency. |

Keep view markup, styles, and behavior together where they are feature-specific. Extract shared controls when two screens actually share semantics. An app-level owner can handle session, remote selection, navigation, and notifications while pages keep their own forms. The current section navigation does not require Vue Router or Pinia. Vue 3 supports Options API, so feature logic can be moved incrementally before extracting composables.

The compatibility work includes object-style root data, `new Vue`, `beforeDestroy`, template filters, custom directive hooks, and 31 direct `this.$set` or `this.$delete` calls. Preserve splice semantics when removing array elements. Check two-way bindings, watcher behavior on collection mutations, refs, and modal focus when moving template fragments or introducing Teleport. CSS in the Go base template relies on the current mount structure and should move deliberately into shell styles. See the [Vue migration guide](https://v3-migration.vuejs.org/breaking-changes/).

## Build integration

Use `internal/frontend/src` for SFCs, `public` for stable public resources, and `dist` for generated assets. Keep the npm manifest and lockfile in `internal/frontend`. At cutover, generate `dist` before compiling the Go packages that embed it. A Node builder stage runs `npm ci` and `npm run build`, then copies the result into the Go stage. Add the same ordering to direct Go builds and CI via shared build instructions, and ignore generated output and `node_modules`. The runtime image continues to ship the existing Go binary and runtime tools.

Go should serve the generated index and explicitly allow `/assets/` in the embedded static handler. Update the handler and navigation fallback together, with tests for existing and missing assets and content types. Preserve the existing API routes and stable manifest and service-worker URLs. Validate the resulting image and deployment bundle through the workflow. The installer consumes release artifacts, so the Node toolchain belongs in CI and the Docker build. See the [Vite backend integration guide](https://vite.dev/guide/backend-integration.html).

## Dependency decisions

| Current | Migration decision |
| --- | --- |
| Vue 2.7.16, Vue I18n 8.28.2 | Vue 3 and the Vite Vue plugin. Remove Vue I18n entirely. |
| Tailwind CSS 3.4.10, shipped as CSS | Build Tailwind 4 through Vite. Inventory utility overrides and verify browser support, control focus, dark mode, and the Preflight changes before activating the new styles. [Tailwind upgrade guide](https://tailwindcss.com/docs/upgrade-guide). |
| GridStack 10.3.1, loaded from jsDelivr | Bundle locally and load with Dashboard. Preserve widget layout data and let GridStack own drag and resize while Vue owns rendering. Start with the same grid version and explicitly test DOM ownership. [GridStack Vue 3 example](https://gridstackjs.com/demo/vue3js.html). |
| ApexCharts 3.54.1 and Vue ApexCharts 1.6.2 | Keep chart options and the existing engine initially. A small Vue component can manage the chart lifecycle or use a compatible Vue 3 wrapper. Check the license of any proposed engine upgrade independently of the bundled MIT release. |
| SortableJS 1.15.7 | Keep for rule order and load with Firewall. |
| Marked 18.1.2 | Keep with its existing documentation-rendering path and preserve the current HTML handling. |
| js-sha256 1.0.0 and vendored Timeago | Preserve existing behavior during cutover. Evaluate native APIs separately against existing authentication or formatting contracts. |

The core frontend loads GridStack from a CDN today. Optional DiceBear avatars also use an external service. Handle the avatar setting explicitly when making the core application self-contained.

Candidate build dependencies checked against the npm registry on 2026-12-12 are Vue 3.5.47, Vite 8.4.2, the Vue plugin 6.1.1, and Tailwind 4.3.5 with its Vite plugin. The registry lists these packages as MIT. Vite's Node requirement is compatible with the existing Node 24 CI setup. Pin the versions and commit the lockfile during implementation. ApexCharts 8.10.0 and the current Vue 3 wrapper have separate license files according to npm metadata. Review the exact release terms before adopting either. The version of the bundled Timeago file is unverified.

## Dashboard and PWA

Keep the current widget grid and saved layouts. Move chart settings, traffic/history, and gateway status to component boundaries that own chart creation and destruction. Keep server histories and live samples in the shared data layer. Preserve current handling of tab visibility and server changes. Check that repeated Dashboard navigation neither duplicates pollers nor retains chart instances. Cosmetic Dashboard decisions belong in the user's review of the seeded preview.

Stage 12 keeps the native service worker and resolves Vite assets relative to the panel URL. The worker caches hashed chunks first and revalidates stable assets. Go fingerprints the embedded frontend so a rebuild can trigger an update. The update notice asks before reloading the current tab, and an old tab still has access to recent cached chunks. See the [PWA behavior and acceptance checks](../internal/frontend/PWA.md).

## Functional acceptance during migration

- Compile SFC templates in CI and keep API and database tests covering their existing contracts.
- Replace the tests that instantiate Vue 2 or inspect Go template strings. Preserve their behavioral checks in module tests or browser scenarios.
- Exercise first-run setup, login and revocation, backup restore entry, remote switching, navigation and modal keyboard behavior, and representative CRUD forms.
- Exercise Dashboard saved layout reload, chart updates, theme switching, and foreground resume. Verify PWA registration, cache boundaries, reconnect, and a real update across two builds.
- Use the two seeded previews for user-led visual review. See [preview instructions](../deploy/tests/frontend/README.md).
- Recommended model for the next implementation stage is GPT-6.2 Sol with Medium reasoning for the build and shell cutover.

## Stage 13.1 Tailwind preparation

The Go shell loads `www/css/tailwind-legacy.css` first, followed by `www/css/app.css` and the Vite entry styles. The first file contains the existing Tailwind 3 output and its 450px breakpoint. The second contains manually added utilities and Cascade styles. Their order preserves the existing cascade.

For the Tailwind 4 cutover, use the Vite plugin and scan the Vue components in `src`, the Go templates in `templates`, and the runtime code in `www/js`. Review class bindings for utilities assembled from fragments and make those class names explicit. The standalone documentation viewer has its own asset entry points.

Carry forward the root `.dark` selector and the `xxs` breakpoint. Review the manual utility block in `app.css` against generated utilities before removing duplicates. Compare Preflight defaults, especially border color, focus rings, placeholder color, and native form controls. Check Dashboard and Firewall layouts in both themes, and verify the embedded stylesheet URLs and PWA updates at the root and under the admin path.

## Stage 13.2 Tailwind 4 build

Vite generates the Tailwind 4.3.5 stylesheet from `src/tailwind.css` and lists it in the entry manifest. The Go shell loads the hashed stylesheet before `www/css/app.css`, which still holds Cascade overrides. The source list includes Vue components, Go templates, and first-party runtime scripts. The stylesheet specifies Cascade's selector-driven dark mode, pixel breakpoints, and compatibility values for existing borders, placeholders, and colors.

Use Safari 16.4+, Chrome 111+, or Firefox 128+ for the Tailwind 4 frontend. Review shared controls, Dashboard, and the Firewall dialog on the seeded desktop and mobile preview in stage 13.3. [Tailwind upgrade guide](https://tailwindcss.com/docs/upgrade-guide)

## Stage 13.3 Stylesheet cleanup

The generated stylesheet now supplies the responsive, state, and color utilities previously copied into `www/css/app.css`. Existing utility colors are recorded in the Tailwind theme. Cascade's component styles and deliberate dark-mode adjustments remain in the application stylesheet. The embedded frontend test checks dark text utilities in the CSS referenced by Vite's manifest.

## Stage 14 Frontend dependencies

The standalone API guide uses the official Marked 18.4.1 browser bundle at its existing relative asset URL. SortableJS 1.15.7 is pinned in npm and imported by the lazy Firewall page. The peer handshake timestamp uses English `Intl.RelativeTimeFormat` with the previous unit thresholds, rounding, and near-present wording.

## Stage 15 Dashboard grid

Dashboard loads GridStack 14.1.1 on demand. The grid uses the library's CSS custom properties and keeps the desktop float mode. Compact adoption starts from the saved widget order. Each rebuild restores widget size constraints, and layout saves include explicit dimensions even at the minimum size. Existing per-server layouts use the same format.

## Stage 15.2 Dashboard charts

Monitoring widgets lazy-load uPlot. Metric area charts retain saved colors and periods. Gateway history shows one stepped series per status on a shared 0–100% scale. Chart interaction uses the built-in cursor and legend. The backend metrics endpoints and saved widget layout format remain compatible.
