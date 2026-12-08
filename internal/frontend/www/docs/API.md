# Cascade — API Reference (Go Rewrite)

> **Base URL:** `/api`
> **Auth:** All routes except session, lang, release, remember-me and UI-flag stubs require either a valid session cookie **or** an API token (`Authorization: Bearer ws_...`).
> **Content-Type:** `application/json`

---

## Authentication

### Session (Web UI)

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/session` | Current session state. Returns `{ authenticated, requiresPassword, totp_pending, username }` |
| `POST` | `/api/session` | Login step 1. Body: `{ username, password, remember? }`. Returns `{ authenticated: true }` or `{ totp_required: true }` |
| `DELETE` | `/api/session` | Logout |
| `POST` | `/api/auth/totp/verify` | Login step 2 (TOTP). Body: `{ code }`. Returns `{ authenticated: true }`. Requires a valid ten-minute login challenge. |

Browser sign-ins last 400 days and survive normal process/container restarts and updates when the data volume is preserved. Authenticated API activity, including background panel polling, renews the server expiry and cookie at most once per day; last activity is recorded at most once per minute. The legacy `remember` field is accepted but ignored. Password verification and TOTP login retain the response shapes above. Incomplete TOTP logins expire after ten minutes and do not authorize protected endpoints.

HTTP uses the `session_id` cookie; HTTPS uses `session_id_https`. Both are persistent, `HttpOnly`, and `SameSite=Strict`; HTTPS cookies also use `Secure`. HTTPS is recognized only through the actual TLS connection or the existing trusted Caddy metadata. HTTP and HTTPS sign-ins, different hostnames/IPs, and different browser profiles are separate sessions. Clearing cookies or using private browsing can end sign-in earlier; browser retention policies still apply.

### Active browser sessions

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/sessions` | List active browser sign-ins: `{ sessions: [...] }`. Administrators see all users; other users see only their own. |
| `DELETE` | `/api/sessions/:id` | Revoke an accessible session: `{ ok: true, current: boolean }`. Returns `404` for absent/inaccessible sessions and `401` without an authenticated identity. |

Each session contains `id`, `user_id`, `username`, `device`, `browser`, `os`, `login_ip`, `last_ip`, `created_at`, `last_seen_at`, `expires_at`, and `current`. Times use UTC RFC 3339. Device information is an approximate interpretation of User-Agent, with unknown values displayed explicitly. Session IDs are public management identifiers, not browser credentials; cookie tokens and their hashes are never returned.

The current browser session sorts first, followed by most recent activity. Bearer requests have no current browser session, even if a browser cookie is also present. In Remote Server mode this list belongs to the selected server and uses its stored Bearer token; API tokens themselves are managed separately.

Revocation and logout take effect on subsequent requests. Rejected browser authentication returns `401` with `X-Cascade-Session-Expired: 1`; credential-validation errors such as a wrong current password do not include this signal. The remote proxy strips this header from upstream responses so a remote authentication failure cannot sign out the local browser.

Changing a password or enabling/disabling 2FA revokes the user's other browser sessions and all pending challenges. The current browser session is retained; an administrator resetting another user's password revokes all of that user's sessions. Deleting a user removes their sessions. Restoring a backup clears browser sessions and pending challenges before installation. API tokens retain their existing lifecycle.

Upgrading from the former in-memory session store requires one sign-in because existing sessions cannot be migrated. For warning-free access over a VPN, see the [HTTPS over VPN guide](https://github.com/alexnikon/cascade/blob/master/deploy/caddy/README.md#browser-sign-in-and-https-over-vpn).

### Users management

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/users` | List all users. Returns `{ users: [...] }` |
| `POST` | `/api/users` | Create user. Body: `{ username, password }`. Returns `{ user }` |
| `GET` | `/api/users/me` | Current user info |
| `PATCH` | `/api/users/me` | Change own password. Body: `{ currentPassword, password }` |
| `PATCH` | `/api/users/:id` | Update username or password. Body: `{ username?, password?, currentPassword? }` (the caller's current password is required for password changes) |
| `DELETE` | `/api/users/:id` | Delete user (cannot delete the last user) |
| `POST` | `/api/users/:id/set-admin` | Grant or revoke admin role. Body: `{ admin: bool }`. Admin only. Cannot revoke the last admin |

### TOTP (2FA) setup

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/users/me/totp/setup` | Generate TOTP secret. Returns `{ secret, qr_uri, qr_png }`. Secret held in a ten-minute challenge bound to the current browser session or Bearer token. |
| `POST` | `/api/users/me/totp/enable` | Confirm and activate TOTP. Body: `{ code }` |
| `POST` | `/api/users/me/totp/disable` | Deactivate TOTP. Body: `{ code }` (current TOTP code required) |

### API Tokens (programmatic access)

Long-lived tokens for scripts and automation. No TOTP required.
Token format: `ws_` + 64 hex chars. Only SHA-256 hash is stored — raw value shown once at creation.

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/tokens` | List current user's tokens. Returns `{ tokens: [{id, name, last_used, created_at}] }` |
| `POST` | `/api/tokens` | Create token. Body: `{ name }`. Returns `{ token, raw_token }` — `raw_token` shown **once** |
| `DELETE` | `/api/tokens/:id` | Revoke token |

**Usage:**
```bash
# Login to get session cookie
curl -c /tmp/ws.cookie -X POST https://<IP>/<ADMIN_PATH>/api/session \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"..."}'

# Use Bearer token (no session, no TOTP)
curl -H "Authorization: Bearer ws_<token>" \
  https://<IP>/<ADMIN_PATH>/api/tunnel-interfaces
```

---

## Version & Updates

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `GET` | `/api/version` | ❌ public | Current version and latest GitHub release status. Response: `{ version, gitCommit, latestVersion, releaseURL, changelog?, updateStatus: "available" | "current" | "unknown", updateAvailable: bool, checkedAt, error? }` |
| `POST` | `/api/version/check` | ❌ public | Force an immediate GitHub release check, bypassing the 24 h cache. Returns the same shape as `GET /api/version`. |
| `GET` | `/api/health` | ❌ public | Health check. Response: `{ status: "ok", version, host }` |

`version` is `"dev"` for local builds without ldflags. Injected at build time via:
```
-ldflags "-X ...version.Version=v1.2.3 -X ...version.GitCommit=abc1234"
```
The first check happens 10 s after startup. Results are cached in memory, so
`/api/version` always returns immediately. GitHub errors are reported in the existing
`error` field without affecting Cascade startup.
Builds without recognizable version or commit metadata return `updateStatus: "unknown"` and never claim that a release update is available.

---

## Settings

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/settings` | Global settings + runtime info |
| `PUT` | `/api/settings` | Partial update. Body: see below |
| `GET` | `/api/settings/domain-alias-dns` | Get the resolver settings for background updates of domain aliases |
| `PUT` | `/api/settings/domain-alias-dns` | Update the resolver settings (admin only) |
| `GET` | `/api/settings/metrics` | Safe Prometheus and history settings |
| `PUT` | `/api/settings/metrics` | Update metrics settings (admin only; token is write-only) |

`GET /api/settings/domain-alias-dns` returns `mode` (`system` or `custom`),
`servers` (the configured custom IP addresses), `effectiveServers` (active DNS
endpoints with ports), and `canManage`. Send `mode` and `servers` in a PUT
request. System mode uses the container's system resolvers and an empty
`servers` list. Custom mode accepts one to three distinct IPv4 or IPv6
addresses in priority order on port 53. Changes apply immediately to
background lookups of exact domain aliases. The interface DNS proxy continues
to use system upstreams.

`GET /api/settings/metrics` returns `enabled`, `port`, the fixed `path` value
`/metrics`, `listening`, a safe `listenError`, `mode` (`vpn` or
`public_https`), `interfaceId`, `interfaces`, `endpointUrl`, `publicUrl`,
`publicSupported`, `publicError`, `configurationRequired`,
`connectedPeerThresholdSeconds` (always `180`), `tokenConfigured`,
`historyEnabled`, and `canManage`. A public backend ready state does not prove
that Caddy or certificate trust has been configured at the external URL.

PUT accepts
`{ enabled, mode, interfaceId, port, historyEnabled, token?, clearToken? }`.
An enabled VPN endpoint requires an available selected interface; Public HTTPS
requires a configured token and the standard local-proxy network setup.
`connectedPeerThresholdSeconds` is accepted for compatibility and ignored.
The token is write-only; blank preserves it. Removing it while Public HTTPS is
enabled is rejected. Existing endpoints are disabled once on access-mode upgrade.

**GET /api/settings — response fields:**

Returns `GlobalSettings` merged with runtime-only fields:

| Field | Type | Description |
|-------|------|-------------|
| `dns` | string | DNS server for client configs |
| `mtu` | int | MTU for client configs. `0` = not set (WireGuard picks automatically). Range: 576–9000 |
| `defaultPersistentKeepalive` | int | Default persistent keepalive (seconds) |
| `defaultClientKeepaliveTimeout` | string | Optional `KeepaliveTimeout` for new AWG 3.1 clients (seconds or an inclusive range) |
| `defaultClientAllowedIPs` | string | Default AllowedIPs for new client peers |
| `gatewayWindowSeconds` | int | Gateway monitoring sliding window (seconds) |
| `gatewayHealthyThreshold` | number | Minimum probe success percentage for Healthy. Equivalent ICMP packet loss limit: 100 minus this value. |
| `gatewayDegradedThreshold` | number | Minimum probe success percentage for Degraded when below the Healthy threshold. Equivalent ICMP packet loss limit: 100 minus this value. |
| `subnetPool` | string | CIDR pool for auto-assigning subnets on quick-create, e.g. `"192.168.0.0/16"`. Must be a network address. Invalid value → **400** |
| `portPool` | string | Port pool for quick-create, e.g. `"51831-65535"` (ranges and comma-lists supported). Invalid value → **400** |
| `defaultFwPolicy` | string | Default firewall policy: `"accept"` or `"drop"`. Default `"accept"` |
| `routerName` | string | Human-readable router name (shown in sidebar) |
| `publicIPMode` | string | Public IP resolution mode: `"auto"` (IPv4 only) or `"manual"` |
| `publicIPManual` | string | Manual public IP (used when `publicIPMode="manual"`) |
| `chartType` | int | Traffic chart type: `0`=off, `1`=line, `2`=area, `3`=bar |
| `hostname` | string | *(runtime)* Container hostname |
| `resolvedPublicIP` | string | *(runtime)* Resolved public IP for peer endpoints |
| `publicIPWarning` | string | *(runtime)* Warning if public IP is unavailable |
| `awgMode` | string | *(runtime)* `"kernel"` or `"userspace"` (amneziawg-go) |
| `networkMode` | string | *(runtime)* `"host"`, `"bridge"`, or `"none"` — Docker network mode |

**PUT /api/settings — accepted fields:**

`{ dns?, mtu?, defaultPersistentKeepalive?, defaultClientKeepaliveTimeout?, defaultClientAllowedIPs?, gatewayWindowSeconds?, gatewayHealthyThreshold?, gatewayDegradedThreshold?, subnetPool?, portPool?, defaultFwPolicy?, routerName?, publicIPMode?, publicIPManual?, chartType?, lang? }`

`lang` — UI language: `"en"` or `"ru"`. Also reflected in `GET /api/lang`.

`mtu` — global MTU written into client config `[Interface]` sections. Can be overridden per-interface via `PATCH /api/tunnel-interfaces/:id` (`mtu` field).

`GET /api/settings` also returns runtime-only `awgEngineVersion`, `awgToolsVersion`, `awgMaxProtocol`, `awg3Supported`, and `awg3SupportError` fields.

---

## Versioned AmneziaWG Templates

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/templates` | List all templates |
| `POST` | `/api/templates` | Create template. `protocolVersion` is `2.0` or `3.1`; existing payloads without the field remain AWG 2.0. AWG 3.1 also accepts `headerProtectionKey`, six range fields, `randomTrailers`, and `disableCookies`. |
| `GET` | `/api/templates/:id` | Get template |
| `PUT` | `/api/templates/:id` | Update template |
| `DELETE` | `/api/templates/:id` | Delete template |
| `POST` | `/api/templates/:id/set-default` | Set as default |
| `POST` | `/api/templates/:id/apply` | Return an exact copy of the versioned parameters, including the AWG 3.1 shared header key. |
| `POST` | `/api/templates/generate` | Generate parameters. Body: `{ protocolVersion?: "2.0"|"3.1", profile, intensity, host?, browser?, saveName? }`; protocol defaults to `3.1`. |

---

## Tunnel Interfaces

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/tunnel-interfaces` | List interfaces. Returns `{ interfaces: [...] }` |
| `POST` | `/api/tunnel-interfaces` | Create. Body: `{ name, address, listenPort, protocol, disableRoutes?, natDisabled?, settings? }` |
| `POST` | `/api/tunnel-interfaces/quick-create` | Create and start a client interface. `protocol` accepts `wireguard-1.0`, `amneziawg-2.0`, or `amneziawg-3.1`; matching protocol defaults are isolated. Unsupported AWG 3.1 runtimes return `409`. |
| `POST` | `/api/tunnel-interfaces/import-conf` | Import a WireGuard/AmneziaWG client `.conf` file as an uplink (client-mode) interface. `DisableRoutes` is always set to `true` — the kernel routing table is not modified. Body: `{ name: string, conf: string }`. Response: `{ interface, peer, started: bool, startError?: string, conflictWarning?: string }` |
| `POST` | `/api/tunnel-interfaces/import-interface` | Restore a native Cascade interface export. Body: `{ json: string, listenPort: int }`. Server and peer keys are preserved. |
| `GET` | `/api/tunnel-interfaces/:id` | Get interface |
| `PATCH` | `/api/tunnel-interfaces/:id` | Update (hot-reload via syncconf). Body: `{ name?, address?, listenPort?, natDisabled?, publicHost?, mtu?, settings? }`. `publicHost` overrides the global Public IP for this interface's peer configs (useful for transit/relay setups). `mtu` overrides the global MTU for this interface (`0` = use global). Changing `natDisabled` on a running interface triggers `Restart()` |
| `DELETE` | `/api/tunnel-interfaces/:id` | Delete interface |
| `POST` | `/api/tunnel-interfaces/:id/start` | Start. Returns `{ interface }` |
| `POST` | `/api/tunnel-interfaces/:id/stop` | Stop. Returns `{ interface }` |
| `POST` | `/api/tunnel-interfaces/:id/restart` | Restart. Returns `{ interface }` |
| `GET` | `/api/tunnel-interfaces/:id/export-params` | S2S export. Returns `{ name, publicKey, endpoint, address, protocol, presharedKey? }` |
| `GET` | `/api/tunnel-interfaces/:id/export-obfuscation` | Versioned AmneziaWG transport parameters as JSON |
| `GET` | `/api/tunnel-interfaces/:id/export` | Download a native Cascade interface export, including peers by default. Use `?peers=0` to omit peers. |
| `GET` | `/api/tunnel-interfaces/:id/backup` | Download interface + all peers as JSON |
| `PUT` | `/api/tunnel-interfaces/:id/restore` | Restore peers from backup. Removes existing peers first |

---

## Peers

Base path: `/api/tunnel-interfaces/:id/peers`

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/peers` | List peers. Returns `{ peers: [...] }` |
| `POST` | `/peers` | Create peer. Body: `{ name, peerType (client/interconnect), clientAllowedIPs?, persistentKeepalive?, persistentKeepaliveV3?, clientKeepaliveTimeout?, expiredAt? }`. Response includes `totalRx`/`totalTx` (accumulated traffic counters from SQLite, persist across restarts) and `latestHandshakeAt` (last handshake timestamp, persisted across restarts; `null` if peer never connected) |
| `POST` | `/peers/import-json` | Create interconnect peer from exported JSON |
| `GET` | `/peers/:peerId` | Get peer |
| `PATCH` | `/peers/:peerId` | Update peer fields. Accepts: `name?, endpoint?, allowedIPs?, clientAllowedIPs?, persistentKeepalive?, persistentKeepaliveV3?, clientKeepaliveTimeout?, enabled?, expiredAt?, rateDown?, rateUp?`. Fields `rateDown`/`rateUp` — bandwidth limit in **kbps** (0 = unlimited), enforced via `tc HTB + police` on the server; the UI accepts **Mbit/s** and converts automatically |
| `DELETE` | `/peers/:peerId` | Delete peer |
| `GET` | `/peers/:peerId/config` | Download WireGuard config file |
| `POST` | `/peers/:peerId/enable` | Enable peer |
| `POST` | `/peers/:peerId/disable` | Disable peer |
| `POST` | `/peers/:peerId/reset-traffic` | Reset accumulated client or S2S peer RX/TX without disconnecting. No body; returns **204**, **404** for a missing interface/peer, **400** for an unsupported peer type, or **500** if baseline collection or persistence fails. |
| `PUT` | `/peers/:peerId/name` | Rename peer. Body: `{ name }` |
| `PUT` | `/peers/:peerId/address` | Update overlay address. Body: `{ address }` → stored as AllowedIPs |
| `PUT` | `/peers/:peerId/expireDate` | Set expiry. Body: `{ expireDate }` — RFC3339 or YYYY-MM-DD, empty clears |
| `GET` | `/peers/:peerId/export-json` | Export interconnect peer as JSON (interconnect only) |

`clientKeepaliveTimeout` sets `KeepaliveTimeout` in the downloaded AWG 3.1 client's
`[Interface]` section. It accepts a string with seconds or an inclusive range
such as `"5-15"`, with bounds from 0 through 65535. Omit it on creation to copy
the global default, or send an empty string to inherit the interface value.
Omit it on update to keep the saved value, or send an empty string to restore
inheritance. Peer backups and native interface exports preserve the override.

`persistentKeepaliveV3` is an optional range string for AWG 3.1 and AWG 2.0 when running AmneziaWG tools and engine 3.1 or newer (`"5-25"`):
use inclusive whole-second bounds with `1 <= min <= max <= 65535`.
It overrides the existing numeric `persistentKeepalive` while preserving that
fallback. In PATCH, omission preserves the range and `""` clears it; null and
non-string values are rejected. A nonempty range on another protocol is rejected.
The range is preserved in peer JSON and native interface exports/imports, and in
AWG 2.0 and AWG 3.1 `.conf` imports. If an AWG 2.0 server switches to a legacy runtime, it applies the numeric fallback while retaining the saved range in client exports. The range is never enabled automatically.

Traffic totals (`totalRx`/`totalTx`) persist across restarts and measure usage since the last reset. Reset also lowers the current peer Prometheus counters and the interface totals derived from them. Existing Prometheus history is retained. Raw `transferRx`/`transferTx` remain technical WireGuard counters for rate calculation and are not reset. No interface restart or client config update is required. For S2S, reset affects only the selected peer on the selected server; counters on the opposite server are unchanged.

---

## Routing

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/routing/table` | Kernel routes. Query: `?table=main` (default) |
| `GET` | `/api/routing/tables` | Routing tables from `ip rule show`. Returns `{ tables: [...] }` |
| `GET` | `/api/routing/test` | Route lookup. Query: `?ip=<dst>[&src=<src>][&mark=<fwmark>]`. With `src`: SimulateTrace (PBR) → `ip route get <dst> mark <fwmark>`. Returns `{ result, matchedRule, steps }` |
| `GET` | `/api/routing/routes` | Static routes (DB). Returns `{ routes: [...] }` |
| `POST` | `/api/routing/routes` | Create static route. Body: see below |
| `PATCH` | `/api/routing/routes/:id` | Update or toggle: `{ enabled: bool }` |
| `DELETE` | `/api/routing/routes/:id` | Delete route |

**Route structure (POST/PATCH body):**

| Field | Type | Description |
|-------|------|-------------|
| `destination` | string | CIDR or `"default"` (required) |
| `gateway` | string | Manual next-hop IP. Manual mode only |
| `dev` | string | Interface name (optional in manual mode) |
| `gatewayId` | string | Gateway ID from Gateways section — `via`/`dev` resolved automatically |
| `gatewayGroupId` | string | Gateway Group ID — **automatic failover** between tiers when gateway goes down |
| `metric` | int | Route metric (optional) |
| `table` | string | Routing table (default `"main"`) |
| `description` | string | Description (optional) |

> `gateway`/`dev` and `gatewayId`/`gatewayGroupId` are mutually exclusive — set one of the three.
> `gatewayId` and `gatewayGroupId` are mutually exclusive.

**Failover with GatewayGroup:**
When a route is bound to a gateway group (`gatewayGroupId`):
- Normal operation: route goes via tier 1 gateway (highest priority)
- When tier 1 goes down (status `"down"` from GatewayMonitor): immediate switch to tier 2
- When tier 1 recovers: switch back to tier 1 after 30 s (anti-flap)

---

## NAT


**Direct Egress IPv4.** Client-interface POST and PATCH accept `directEgressIPv4`
and `strictEgress`. For example:

```json
{"directEgressIPv4":"45.88.177.142","strictEgress":true}
```

Omitted PATCH properties keep their current values. Set `directEgressIPv4` to
`""` or `null` and `strictEgress` to `false` to restore the prior NAT
behavior. Strict Egress requires a Direct Egress IPv4. Cascade validates that
the address is assigned to the default IPv4 WAN and differs from its primary
source address. This feature is for routed IPv4 client interfaces.

Responses include the configured fields and `directEgressStatus` with
`state` (`inactive`, `applied`, or `error`), optional `wan`, and an optional
diagnostic `error`. A saved setting can be in error while the kernel state
recovers. Address loss and return are monitored automatically. Temporary
failures retry with bounded exponential backoff. Permanent failures pause
until relevant network state changes or the operator submits the egress
settings again. A rejected update keeps the previous configuration.

SNAT applies to unmarked direct IPv4 traffic matching the kernel
`ru_ips` set. Strict Egress blocks direct WAN IPv4 with any other source and
direct IPv6 on the WAN. PBR and WAN fallback remain independently configured.
Strict Egress blocks a WAN fallback that would use the primary address.
Endpoints and existing client profiles stay valid. Existing connections
retain their original conntrack mapping until they close. With Strict
Egress, connections mapped to a previous address must reconnect.


### Outbound Source NAT

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/nat/interfaces` | Host network interfaces. Returns `{ interfaces: [...] }` |
| `GET` | `/api/nat/rules` | NAT rules + auto-rules from tunnel interfaces. Returns `{ rules: [...] }`. Auto-rules have `"auto": true` (read-only) |
| `POST` | `/api/nat/rules` | Create rule. Body: `{ name, source?, sourceAliasId?, outInterface, type (MASQUERADE/SNAT), toSource? (SNAT only), comment? }` |
| `PATCH` | `/api/nat/rules/:id` | Update or toggle: `{ enabled: bool }` |
| `DELETE` | `/api/nat/rules/:id` | Delete rule |

### Port Forwarding (DNAT)

Redirects inbound traffic to another host via `iptables-nft PREROUTING DNAT`.
Each rule creates up to 4 iptables commands per protocol: PREROUTING DNAT + 2× FORWARD ACCEPT + optional POSTROUTING MASQUERADE.

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/nat/dnat` | List DNAT rules. Returns `{ rules: [...] }` |
| `POST` | `/api/nat/dnat` | Create rule. Body: see below |
| `PATCH` | `/api/nat/dnat/:id` | Update or toggle: `{ enabled: bool }` |
| `DELETE` | `/api/nat/dnat/:id` | Delete rule |

**DnatRule fields:**

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `name` | string | ✓ | Rule name |
| `protocol` | string | ✓ | `"tcp"` / `"udp"` / `"both"` |
| `inInterface` | string | | Inbound interface (`"eth0"`, `"ens3"`, …). Empty = any |
| `inPort` | int | ✓ | Inbound port 1–65535 |
| `destIP` | string | ✓ | Destination IP (target server) |
| `destPort` | int | | Destination port 0–65535. `0` = same as `inPort` |
| `masquerade` | bool | | Add POSTROUTING MASQUERADE. **Default: `true`**. Required when the target is a public server with no route back through this machine |
| `comment` | string | | Optional comment |
| `enabled` | bool | | Status (always `true` on creation) |

> **Note on masquerade:** disable only when the target host is connected via a WireGuard
> hub-and-spoke tunnel that already routes replies back through this server.

---

## Gateways

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/gateways` | List gateways with live status. Returns `{ gateways: [...] }` |
| `POST` | `/api/gateways` | Create gateway. Body: `{ name, interface, gatewayIP, monitorAddress?, interval?, windowSeconds?, healthyThreshold?, degradedThreshold?, monitorHttp? }` |
| `GET` | `/api/gateways/:id` | Get gateway |
| `PATCH` | `/api/gateways/:id` | Update gateway |
| `DELETE` | `/api/gateways/:id` | Delete gateway |

### Gateway Groups

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/gateway-groups` | List groups. Returns `{ groups: [...] }` |
| `POST` | `/api/gateway-groups` | Create group. Body: `{ name, members: [{gatewayId, tier}], trigger (packetloss/latency/packetloss_latency) }` |
| `GET` | `/api/gateway-groups/:id` | Get group |
| `PATCH` | `/api/gateway-groups/:id` | Update group |
| `DELETE` | `/api/gateway-groups/:id` | Delete group |

---

## Firewall

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/firewall/interfaces` | Host interfaces for rule binding. Returns `{ interfaces: [...] }` |
| `GET` | `/api/firewall/rules` | Rules sorted by `order`. Returns `{ rules: [...] }` |
| `POST` | `/api/firewall/rules` | Create rule. Body: `{ name?, interface?, protocol?, source (Endpoint), destination (Endpoint), action (accept/drop/reject), gatewayId?, gatewayGroupId?, fallbackToDefault?, comment?, enabled? }` |
| `PATCH` | `/api/firewall/rules/:id` | Update or toggle: `{ enabled: bool }` |
| `DELETE` | `/api/firewall/rules/:id` | Delete rule |
| `POST` | `/api/firewall/rules/:id/move` | Reorder. Body: `{ direction: "up"\|"down" }` |

### Endpoint object

```json
{
  "type": "any | cidr | alias",
  "value": "10.0.0.0/8",
  "aliasId": "<uuid>",
  "portAliasId": "<uuid>",
  "invert": false
}
```

---

## Aliases

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/aliases` | List aliases. Returns `{ aliases: [...] }` |
| `POST` | `/api/aliases` | Create alias. Body: `{ name, type, entries?, comment? }` |
| `GET` | `/api/aliases/:id` | Get alias |
| `PATCH` | `/api/aliases/:id` | Update alias |
| `DELETE` | `/api/aliases/:id` | Delete alias |
| `POST` | `/api/aliases/:id/upload` | Upload prefix list. Body: `{ content: "..." }` |
| `POST` | `/api/aliases/:id/generate` | Generate ipset from RIPE/ipdeny. Body: `{ country?, asn?, asnList? }`. Returns `{ jobId }` |
| `GET` | `/api/aliases/:id/generate/:jobId` | Poll job status. Returns `{ status: "running"\|"done"\|"error", entryCount?, error? }` |

### Domain Alias DNS

Set `domainAliasDNS: true` when creating or updating a tunnel interface to enable
**Use Cascade DNS**. The default is `false`. The listener binds UDP and TCP port 53
on that interface's tunnel address and accepts queries from its enabled client
peers only. Interface responses include `domainAliasDNSStatus` with `address`,
`ready` and an optional `error`. Upstream DNS uses the system resolver configuration;
self-referencing upstreams are excluded. A port conflict is reported as an error.

Client configs list the tunnel address first, followed by any comma-separated
IPv4 or IPv6 addresses in the interface's `dns` field. An empty field uses
only the tunnel address. Cascade adds a split-tunnel `AllowedIPs` route as
needed for its own DNS address. The client chooses when to use the additional
servers. Only queries handled by Cascade can be used to learn Domain Aliases.
When this mode is disabled, `dns` is the regular interface override and falls
back to the global DNS setting when empty. Existing clients must import the
updated config. Host firewall INPUT policy must allow client DNS to the tunnel address.

Domain alias `entries` accepts exact names and a single leading `*.` suffix.
`*.googlevideo.com` matches `r1.googlevideo.com` and deeper subdomains, but not
`googlevideo.com` itself. Exact names are also refreshed proactively; suffixes are
learned from client DNS answers. Matching query names and their CNAME chains add
related A/AAAA records to every matching alias before the answer is returned.
Entries expire by bounded DNS TTL; failure to write an ipset returns SERVFAIL.
Refresh (`POST /api/aliases/:id/refresh`) updates exact names only.

`domainStatus` includes `exactCount`, `suffixCount`, current `ipv4Count`/`ipv6Count`
and a `dnsProxy` map keyed by interface ID. Resolved IPs are transient kernel state.
Removed suffixes stop learning immediately; previously learned addresses remain
until TTL expiry. DoH/DoT and browser Secure DNS bypass this service. Shared IPs
can cause other sites at the same address to follow the same gateway.

### Alias types

| Type | Entries format | Use |
|------|---------------|-----|
| `host` | `["1.2.3.4"]` | Single IPs |
| `network` | `["10.0.0.0/8"]` | CIDR ranges |
| `ipset` | generated | Large prefix sets (kernel ipset) |
| `group` | `["<aliasId>"]` | Combines host/network aliases |
| `client-group` | managed automatically | Kernel ipset populated with IPs of peers belonging to the group. Managed automatically on peer create/update/delete. Used in firewall rules for per-group traffic control. |
| `domain` | `["youtube.com", "*.googlevideo.com"]` | Exact DNS names and learned suffixes; separate IPv4/IPv6 timeout ipsets |
| `port` | `["tcp:443", "udp:53", "any:80"]` | L4 ports |
| `port-group` | `["<portAliasId>"]` | Combines port aliases |

---

## System Backup

### Create Backup

```
POST /api/system/backup
Content-Type: application/json
Authorization: Bearer ws_...

{ "password": "optional" }
```

| Field | Type | Description |
|-------|------|-------------|
| `password` | string | Optional. If provided — file is encrypted with AES-256-GCM. Empty string or absent — no encryption. |

**Response:** binary stream (file download).

| Password | Filename | Content-Type |
|----------|----------|--------------|
| Not set | `cascade-backup-YYYYMMDD-HHMMSS.tar.gz` | `application/gzip` |
| Set | `cascade-backup-YYYYMMDD-HHMMSS.tar.gz.enc` | `application/octet-stream` |

Archive contents: `awg.db` + `*.save` (ipset files).

**Examples (curl):**

```bash
# Without password
curl -X POST https://<host>/<admin_path>/api/system/backup \
  -H "Authorization: Bearer ws_..." \
  -H "Content-Type: application/json" \
  -d '{}' \
  -o cascade-backup.tar.gz

# With password (encrypted)
curl -X POST https://<host>/<admin_path>/api/system/backup \
  -H "Authorization: Bearer ws_..." \
  -H "Content-Type: application/json" \
  -d '{"password": "mypassword"}' \
  -o cascade-backup.tar.gz.enc
```

### Restore from Backup

```
POST /api/system/restore
Content-Type: multipart/form-data
Authorization: Bearer ws_...
```

| Field | Type | Description |
|-------|------|-------------|
| `backup` | file | `.tar.gz` or `.tar.gz.enc` backup file |
| `password` | string | Required if file is encrypted, otherwise — `400` |

**Response (200):** `{ "message": "Backup restored. Container is restarting…", "restored": N }`

**Errors:**
- `400 "this backup is encrypted — provide the password"` — encrypted file with no password
- `400 "wrong password or corrupted backup file"` — wrong password (data untouched)

After a successful restore, the process exits after 300 ms — Docker restarts the container (`restart: always`).

**Examples (curl):**

```bash
# Unencrypted
curl -X POST https://<host>/<admin_path>/api/system/restore \
  -H "Authorization: Bearer ws_..." \
  -F "backup=@cascade-backup.tar.gz"

# Encrypted
curl -X POST https://<host>/<admin_path>/api/system/restore \
  -H "Authorization: Bearer ws_..." \
  -F "backup=@cascade-backup.tar.gz.enc" \
  -F "password=mypassword"
```

### Automated Backup (cron)

```bash
#!/bin/bash
# /etc/cron.daily/cascade-backup
DATE=$(date +%Y%m%d-%H%M%S)
DEST="/var/backups/cascade"
mkdir -p "$DEST"

curl -sf -X POST https://<host>/<admin_path>/api/system/backup \
  -H "Authorization: Bearer ws_..." \
  -H "Content-Type: application/json" \
  -d '{"password": "your-backup-password"}' \
  -o "$DEST/cascade-$DATE.tar.gz.enc"

# Delete backups older than 30 days
find "$DEST" -name "*.tar.gz.enc" -mtime +30 -delete
```

---

## Compatibility Stubs

Legacy endpoints retained for frontend compatibility. Read-only, return safe defaults.

### Unauthenticated

| Method | Path | Returns |
|--------|------|---------|
| `GET` | `/api/lang` | `"en"` |
| `GET` | `/api/release` | `999999` (suppresses update banner) |
| `GET` | `/api/remember-me` | `false` (persistent sign-in is always enabled) |
| `GET` | `/api/ui-traffic-stats` | `false` |
| `GET` | `/api/ui-chart-type` | `0` |
| `GET` | `/api/ui-sort-clients` | `false` |
| `GET` | `/api/wg-enable-expire-time` | `false` |
| `GET` | `/api/ui-avatar-settings` | `{ dicebear: null, gravatar: false }` |

### Authenticated

| Method | Path | Returns |
|--------|------|---------|
| `GET` | `/api/wireguard/client` | `[]` — admin tunnel not yet implemented |
| `ALL` | `/api/wireguard/*` | `501 Not Implemented` |
| `GET` | `/api/system/interfaces` | `{ interfaces: [...] }` — host interfaces |

---

## Response Conventions

- All list endpoints return a **named wrapper**: `{ peers/interfaces/rules/routes/... : [...] }` — never a bare array
- Errors: `{ error: "message" }` with appropriate HTTP status (400 / 401 / 404 / 500)
- Toggle via PATCH: `{ enabled: true|false }` — no other fields required
- Timestamps: RFC3339 UTC — `"2026-03-19T10:00:00Z"`
- Interface IDs: string slugs — `"wg10"`, `"wg11"`, …
- All other IDs: UUID v4

### Client AllowedIPs

Global settings expose the manual `defaultClientAllowedIPs` string. Client peer create, read, and update APIs expose the manual `clientAllowedIPs` string. New peers without an explicit list inherit the global default. When exporting a peer with an empty list, the global default is used; if both are empty, the full-tunnel default is `0.0.0.0/0, ::/0`.

Client AllowedIPs are independent of Firewall aliases. Legacy routing mode and alias fields in requests and JSON backups are ignored and are omitted from responses and new backups. Existing saved manual values are preserved when upgrading. Cascade DNS retains its required VPN host route.

## Administrative web access

`GET /api/settings/web-access` returns `{state, interfaces, supported, canManage}`.
The state contains `policy: {enabled, interfaceId, clients: [{name, ip, interface}]}`,
`pending`, `expiresAt`, and `error`. The default is unrestricted web access.

An administrator can POST that policy to `/api/settings/web-access/trial` for a
120-second trial, then POST `{}` to `/api/settings/web-access/confirm` through the
selected administrative VPN, or `/api/settings/web-access/cancel` to restore the
previous policy. Disabling is confirmed through the previous VPN. An expired
trial or process restart restores the last confirmed policy.

In VPN-only mode, other VPN interfaces cannot access the panel. Exact machine
IP/interface exceptions require valid Bearer tokens and permit only API requests;
they cannot log in with passwords, open the panel, or modify this policy. The
backend must bind to loopback behind the updated Caddy proxy on port 443.

One-time configuration links and generation endpoints have been removed. Use the
authorized peer `/config` endpoint for downloads and wgbot delivery.

## Network Diagnostics

All endpoints require the existing API authentication. Utility streams use Server-Sent Events (`text/event-stream`), finish with `[done]`, and cancel their processes when the client disconnects.

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/diagnostics/ping` | Existing reachability probe, including interface binding; used by the connection wizard. |
| `GET` | `/api/diagnostics/ping/stream` | `host`, optional `source` (interface or IP), `count` (1–20), `size`, `df`, and `tos`. |
| `GET` | `/api/diagnostics/traceroute/stream` | `host`, optional `source` (interface or IP), and `type=udp\|icmp\|tcp`. |


Saved Dashboard widget layouts continue to use `page=dashboard`; the retired Diagnostics graph layout is no longer accepted.
