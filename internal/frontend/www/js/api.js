/* eslint-disable no-unused-vars */
/* eslint-disable no-undef */

'use strict';

export class API {

  constructor() {
    // When set, all calls are transparently proxied through the local server
    // to a remote Cascade instance. The browser never communicates directly
    // with the remote — the token stays on the backend.
    this._remoteId = null;
    this._remoteSelectionGeneration = 0;
    // Optional callback invoked when a proxy call fails with an unrecoverable
    // error (401 Unauthorized or 5xx server error). The app registers this to
    // auto-switch back to local mode when the remote becomes unavailable.
    this._onRemoteError = null;
    this._onUnauthorized = null;
    this._authGeneration = 0;
    this._sessionCheck = null;
  }

  /** Switch all subsequent calls to go through a remote server proxy. */
  setRemote(id) {
    this._remoteId = id;
    this._remoteSelectionGeneration++;
  }

  /** Switch back to the local server. */
  clearRemote() { this.setRemote(null); }

  /** Like call(), but always targets the local server regardless of activeRemoteId. */
  async callLocal(opts) {
    return this.call({ ...opts, local: true });
  }

  // Downloads and multipart requests must react to revoked browser sessions too.
  async _fetch(url, options) {
    const generation = this._authGeneration;
    const response = await fetch(url, options);
    if (response.status === 401 && response.headers.get('X-Cascade-Session-Expired') === '1'
        && generation === this._authGeneration && typeof this._onUnauthorized === 'function') {
      await this._confirmSessionExpiry(generation);
    }
    return response;
  }

  _apiBase() {
    // Compute API base URL from the first path segment of the current page.
    // Works correctly whether the page was loaded with or without a trailing slash,
    // and whether there is a reverse-proxy prefix (e.g. Caddy ADMIN_PATH) or not.
    // Examples:
    //   /a3c8ac6953f44ce1bf1e0c06/  → /a3c8ac6953f44ce1bf1e0c06/api
    //   /a3c8ac6953f44ce1bf1e0c06   → /a3c8ac6953f44ce1bf1e0c06/api  (no trailing slash — safe)
    //   /                           → /api  (direct access, no proxy prefix)
    const segs = window.location.pathname.split('/').filter(Boolean);
    return segs.length > 0
      ? `${window.location.origin}/${segs[0]}/api`
      : `${window.location.origin}/api`;
  }

  async _withDeadline(ms, run, cancellation) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    const abort = () => controller.abort(cancellation.reason);
    if (cancellation?.aborted) abort();
    else cancellation?.addEventListener('abort', abort, { once: true });
    try {
      return await run(controller.signal);
    } finally {
      clearTimeout(timer);
      cancellation?.removeEventListener('abort', abort);
    }
  }

  _isSessionExpired(response) {
    return response.status === 401 && response.headers.get('X-Cascade-Session-Expired') === '1';
  }

  async _confirmSessionExpiry(generation) {
    if (this._sessionCheck?.generation !== generation) {
      const check = { generation };
      this._sessionCheck = check;
      check.promise = (async () => {
        let session;
        try {
          session = await this._withDeadline(6000, async signal => {
            const response = await fetch(`${this._apiBase()}/session`, { cache: 'no-store', signal });
            return response.ok ? await response.json() : null;
          });
        } catch {
          // An unavailable session endpoint cannot confirm that the session ended.
        } finally {
          if (this._sessionCheck === check) this._sessionCheck = null;
        }
        if (session?.authenticated === false && generation === this._authGeneration) {
          this._onUnauthorized?.();
        }
        return session?.authenticated;
      })();
    }
    return this._sessionCheck?.promise;
  }

  async call({ method, path, body, allowStatus = [], local = false, read = false, signal: cancellation }) {
    const apiBase = this._apiBase();

    // If a remote is active, route through the proxy endpoint.
    // Remotes-management calls (/remotes/*) always go to local.
    const requestRemoteId = local ? null : this._remoteId;
    const effectivePath = (requestRemoteId && !path.startsWith('/remotes'))
      ? `/remotes/${requestRemoteId}/proxy${path}`
      : path;

    const url = `${apiBase}${effectivePath}`;
    const options = {
      method: method.toUpperCase(),
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    };
    const generation = this._authGeneration;
    const remoteSelection = this._remoteSelectionGeneration;
    const context = this._readContext?.();
    const safeRead = read && options.method === 'GET';
    const stillCurrent = () => generation === this._authGeneration && remoteSelection === this._remoteSelectionGeneration;
    let res, json, invalidJSON;
    let sessionConfirmed = false;
    for (let attempt = 0; attempt < (safeRead ? 2 : 1); attempt++) {
      cancellation?.throwIfAborted();
      try {
        [res, json, invalidJSON] = await (safeRead ? this._withDeadline(12000, async signal => {
          const response = await fetch(url, { ...options, signal });
          if (response.status === 204) return [response];
          try {
            return [response, await response.json()];
          } catch (error) {
            if (signal.aborted || !(error instanceof SyntaxError)) throw error;
            return [response, undefined, true];
          }
        }, cancellation) : this._fetch(url, options).then(response => [response]));
      } catch (cause) {
        cancellation?.throwIfAborted();
        if (safeRead && attempt === 0 && stillCurrent()) continue;
        const error = new Error('Unable to reach the Cascade server.');
        error.cause = cause;
        if (safeRead && stillCurrent()) this._onReadResult?.(context, path, false);
        throw error;
      }

      cancellation?.throwIfAborted();
      if (!safeRead || !stillCurrent()) break;
      if (this._isSessionExpired(res)) {
        if (sessionConfirmed) break;
        sessionConfirmed = (await this._confirmSessionExpiry(generation)) === true;
        if (sessionConfirmed && attempt === 0 && stillCurrent()) continue;
      } else if (attempt === 0 && [502, 503, 504].includes(res.status) && !allowStatus.includes(res.status)) {
        continue;
      }
      break;
    }

    cancellation?.throwIfAborted();
    // If a proxy call fails with an unrecoverable status (401 or 5xx),
    // notify the app so it can switch back to local mode gracefully.
    // This prevents the user from seeing a confusing "login window" when
    // the remote becomes temporarily unreachable.
    const isProxyCall = requestRemoteId && effectivePath.startsWith(`/remotes/${requestRemoteId}/proxy`);
    const localSessionExpired = res.status === 401 && res.headers.get('X-Cascade-Session-Expired') === '1';
    if (!localSessionExpired && isProxyCall && stillCurrent() && (res.status === 401 || res.status >= 500)) {
      if (typeof this._onRemoteError === 'function') {
        this._onRemoteError(res.status, effectivePath);
      }
    }

    if (safeRead && stillCurrent()) {
      this._onReadResult?.(context, path, !invalidJSON && (res.ok || allowStatus.includes(res.status)));
    }
    if (res.status === 204) return undefined;

    if (!safeRead) {
      try {
        json = await res.json();
      } catch {
        invalidJSON = true;
      }
    }
    if (invalidJSON) throw new Error(`Server error ${res.status}: ${res.statusText}`);
    if (!res.ok && !allowStatus.includes(res.status)) {
      throw new Error(json?.message || json?.error || res.statusText);
    }

    return json;
  }

  async getRememberMeEnabled() {
    return this.call({
      method: 'get',
      path: '/remember-me',
    });
  }

  async getuiTrafficStats() {
    return this.call({
      method: 'get',
      path: '/ui-traffic-stats',
    });
  }

  async getWGEnableExpireTime() {
    return this.call({
      method: 'get',
      path: '/wg-enable-expire-time',
    });
  }

  async getAvatarSettings() {
    return this.call({
      method: 'get',
      path: '/ui-avatar-settings',
    });
  }

  async getSession() {
    return this.callLocal({
      method: 'get',
      path: '/session',
    });
  }

  async createSession({ username, password, remember }) {
    return this.callLocal({
      method: 'post',
      path: '/session',
      body: { username, password, remember },
    });
  }

  async deleteSession() {
    return this.callLocal({
      method: 'delete',
      path: '/session',
    });
  }

  async getSessions() {
    return this.call({ method: 'get', read: true, path: '/sessions' });
  }

  async revokeSession(id) {
    return this.call({ method: 'delete', path: `/sessions/${encodeURIComponent(id)}` });
  }

  // ============================================================
  // Dashboard API
  // ============================================================

  async getDashboardWidgets(page = 'dashboard') {
    return this.call({ method: 'get', read: true, path: `/dashboard/widgets?page=${page}` });
  }

  async putDashboardWidgets(widgets, page = 'dashboard') {
    return this.call({ method: 'put', path: `/dashboard/widgets?page=${page}`, body: { widgets } });
  }

  async getSystemInfo() {
    return this.call({ method: 'get', read: true, path: '/dashboard/system-info' });
  }

  // ============================================================
  // Settings API
  // ============================================================

  async getSettings() {
    return this.call({
      method: 'get', read: true,
      path: '/settings',
    });
  }

  async updateSettings(settings) {
    return this.call({
      method: 'put',
      path: '/settings',
      body: settings,
    });
  }

  async getMetricsSettings() {
    return this.call({ method: 'get', read: true, path: '/settings/metrics' });
  }

  async updateMetricsSettings(settings) {
    return this.call({ method: 'put', path: '/settings/metrics', body: settings });
  }

  async getDomainAliasDNS() {
    return this.call({ method: 'get', read: true, path: '/settings/domain-alias-dns' });
  }

  async updateDomainAliasDNS(settings) {
    return this.call({ method: 'put', path: '/settings/domain-alias-dns', body: settings });
  }

  // ============================================================
  // AWG2 Templates API
  // ============================================================

  async getTemplates() {
    return this.call({
      method: 'get',
      path: '/templates',
    });
  }

  async createTemplate(template) {
    return this.call({
      method: 'post',
      path: '/templates',
      body: template,
    });
  }

  async updateTemplate({ templateId, ...updates }) {
    return this.call({
      method: 'put',
      path: `/templates/${templateId}`,
      body: updates,
    });
  }

  async deleteTemplate({ templateId }) {
    return this.call({
      method: 'delete',
      path: `/templates/${templateId}`,
    });
  }

  async setDefaultTemplate({ templateId }) {
    return this.call({
      method: 'post',
      path: `/templates/${templateId}/set-default`,
    });
  }

  // Catalogues and defaults are supplied by the pinned server-side generator.
  async getGeneratorOptions() {
    return this.call({ method: 'get', path: '/templates/generator-options' });
  }

  async generateTemplate(options = {}) {
    return this.call({ method: 'post', path: '/templates/generate', body: options });
  }

  // ============================================================
  // Tunnel Interfaces API
  // ============================================================

  async getTunnelInterfaces() {
    return this.call({
      method: 'get', read: true,
      path: '/tunnel-interfaces',
    });
  }

  async createTunnelInterface(data) {
    return this.call({
      method: 'post',
      path: '/tunnel-interfaces',
      body: data,
    });
  }

  async importTunnelConfServer({ name, conf }) {
    return this.call({
      method: 'post',
      path: '/tunnel-interfaces/import-conf-server',
      body: { name, conf },
    });
  }

  async parseTunnelConf({ conf }) {
    return this.call({
      method: 'post',
      path: '/tunnel-interfaces/parse-conf',
      body: { conf },
    });
  }

  async importTunnelConf({ name, conf }) {
    return this.call({
      method: 'post',
      path: '/tunnel-interfaces/import-conf',
      body: { name, conf },
    });
  }

  async exportTunnelInterface({ interfaceId, includePeers }) {
    const peers = includePeers ? '1' : '0';
    const res = await this._fetch(`./api/tunnel-interfaces/${interfaceId}/export?peers=${peers}`, {
      headers: { Authorization: `Bearer ${this.token}` },
    });
    if (!res.ok) throw new Error(await res.text());
    return res.blob();
  }

  async importTunnelInterface({ json, listenPort }) {
    return this.call({
      method: 'post',
      path: '/tunnel-interfaces/import-interface',
      body: { json, listenPort },
    });
  }

  async updateTunnelInterface({ interfaceId, ...updates }) {
    return this.call({
      method: 'patch',
      path: `/tunnel-interfaces/${interfaceId}`,
      body: updates,
    });
  }

  async deleteTunnelInterface({ interfaceId }) {
    return this.call({
      method: 'delete',
      path: `/tunnel-interfaces/${interfaceId}`,
    });
  }

  async startTunnelInterface({ interfaceId }) {
    return this.call({
      method: 'post',
      path: `/tunnel-interfaces/${interfaceId}/start`,
    });
  }

  async stopTunnelInterface({ interfaceId }) {
    return this.call({
      method: 'post',
      path: `/tunnel-interfaces/${interfaceId}/stop`,
    });
  }

  async restartTunnelInterface({ interfaceId }) {
    return this.call({
      method: 'post',
      path: `/tunnel-interfaces/${interfaceId}/restart`,
    });
  }

  // ============================================================
  // Peers API (for Tunnel Interfaces)
  // ============================================================

  async getTunnelInterfacePeers({ interfaceId }) {
    return this.call({
      method: 'get', read: true,
      path: `/tunnel-interfaces/${interfaceId}/peers`,
    });
  }

  async getAllTunnelPeers() {
    return this.call({
      method: 'get', read: true,
      path: '/peers',
    });
  }

  async createTunnelInterfacePeer({ interfaceId, ...peerData }) {
    return this.call({
      method: 'post',
      path: `/tunnel-interfaces/${interfaceId}/peers`,
      body: peerData,
    });
  }

  async updateTunnelInterfacePeer({ interfaceId, peerId, ...updates }) {
    return this.call({
      method: 'patch',
      path: `/tunnel-interfaces/${interfaceId}/peers/${peerId}`,
      body: updates,
    });
  }

  async deleteTunnelInterfacePeer({ interfaceId, peerId }) {
    return this.call({
      method: 'delete',
      path: `/tunnel-interfaces/${interfaceId}/peers/${peerId}`,
    });
  }

  async resetPeerTraffic({ interfaceId, peerId }) {
    return this.call({
      method: 'post',
      path: `/tunnel-interfaces/${interfaceId}/peers/${peerId}/reset-traffic`,
    });
  }

  async getPeerConfig({ interfaceId, peerId }) {
    const segs = window.location.pathname.split('/').filter(Boolean);
    const apiBase = segs.length > 0
      ? `${window.location.origin}/${segs[0]}/api`
      : `${window.location.origin}/api`;
    const path = `/tunnel-interfaces/${interfaceId}/peers/${peerId}/config`;
    const requestRemoteId = this._remoteId;
    const effectivePath = (requestRemoteId && !path.startsWith('/remotes'))
      ? `/remotes/${requestRemoteId}/proxy${path}`
      : path;
    const res = await this._fetch(`${apiBase}${effectivePath}`);
    if (!res.ok) throw new Error(res.statusText);
    return res.text();
  }

  async enablePeer({ interfaceId, peerId }) {
    return this.call({
      method: 'post',
      path: `/tunnel-interfaces/${interfaceId}/peers/${peerId}/enable`,
    });
  }

  async disablePeer({ interfaceId, peerId }) {
    return this.call({
      method: 'post',
      path: `/tunnel-interfaces/${interfaceId}/peers/${peerId}/disable`,
    });
  }

  async updatePeerAddress({ interfaceId, peerId, address }) {
    return this.call({
      method: 'put',
      path: `/tunnel-interfaces/${interfaceId}/peers/${peerId}/address`,
      body: { address },
    });
  }

  /**
   * Export Interconnect peer parameters as JSON.
   * Returns an object for transfer to the remote side, which imports it with importPeerJSON.
   * Available only for peers with peerType === 'interconnect'.
   * Fields: name, publicKey, presharedKey, endpoint, persistentKeepalive, allowedIPs, clientAllowedIPs.
   */
  async exportPeerJSON({ interfaceId, peerId }) {
    return this.call({
      method: 'get',
      path: `/tunnel-interfaces/${interfaceId}/peers/${peerId}/export-json`,
    });
  }

  /**
   * Create an Interconnect peer from JSON exported by the other side.
   * peerData is the object returned by exportPeerJSON() on the other side.
   * peerType is automatically set to 'interconnect'.
   * Keys are not generated because they are included in the imported JSON.
   */
  async importPeerJSON({ interfaceId, ...peerData }) {
    return this.call({
      method: 'post',
      path: `/tunnel-interfaces/${interfaceId}/peers/import-json`,
      body: peerData,
    });
  }

  /**
   * Import one or more client .conf files to restore peer private keys,
   * for example after importing an interface from another server.
   * Returns { matched, unmatched: [filenames], peers: [...] }.
   * @param {{ interfaceId: string, files: File[] }}
   */
  async importClientConfigs({ interfaceId, files }) {
    const form = new FormData();
    for (const f of files) form.append('configs', f);
    const res = await this._fetch(`./api/tunnel-interfaces/${interfaceId}/peers/import-client-configs`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.token}` },
      body: form,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: res.statusText }));
      throw new Error(err.message || res.statusText);
    }
    return res.json();
  }

  /**
   * Export this interface's parameters for transfer to the remote side.
   * The remote side imports the JSON through importPeerJSON() and creates a peer for us.
   * Returns: name, publicKey, endpoint, address, protocol, settings (AWG2 only).
   */
  async exportInterfaceParams({ interfaceId }) {
    return this.call({
      method: 'get',
      path: `/tunnel-interfaces/${interfaceId}/export-params`,
    });
  }

  async backupTunnelInterface({ interfaceId }) {
    return this.call({
      method: 'get',
      path: `/tunnel-interfaces/${interfaceId}/backup`,
    });
  }

  async restoreTunnelInterface({ interfaceId, file }) {
    return this.call({
      method: 'put',
      path: `/tunnel-interfaces/${interfaceId}/restore`,
      body: { file },
    });
  }

  // ============================================================
  // System Interfaces API
  // ============================================================

  async getSystemInterfaces() {
    return this.call({
      method: 'get', read: true,
      path: '/system/interfaces',
    });
  }

  // ============================================================
  // Gateways API
  // ============================================================

  async getGateways() {
    return this.call({
      method: 'get', read: true,
      path: '/gateways',
    });
  }

  async createGateway(data) {
    return this.call({
      method: 'post',
      path: '/gateways',
      body: data,
    });
  }

  async updateGateway({ gatewayId, ...updates }) {
    return this.call({
      method: 'patch',
      path: `/gateways/${gatewayId}`,
      body: updates,
    });
  }

  async deleteGateway({ gatewayId }) {
    return this.call({
      method: 'delete',
      path: `/gateways/${gatewayId}`,
    });
  }

  // ============================================================
  // Gateway Groups API
  // ============================================================

  async getGatewayGroups() {
    return this.call({
      method: 'get', read: true,
      path: '/gateway-groups',
    });
  }

  async createGatewayGroup(data) {
    return this.call({
      method: 'post',
      path: '/gateway-groups',
      body: data,
    });
  }

  async updateGatewayGroup({ groupId, ...updates }) {
    return this.call({
      method: 'patch',
      path: `/gateway-groups/${groupId}`,
      body: updates,
    });
  }

  async deleteGatewayGroup({ groupId }) {
    return this.call({
      method: 'delete',
      path: `/gateway-groups/${groupId}`,
    });
  }

  // ============================================================
  // Routing API
  // ============================================================

  async getRoutingTables() {
    return this.call({
      method: 'get', read: true,
      path: '/routing/tables',
    });
  }

  async getKernelRoutes(table = 'main') {
    return this.call({
      method: 'get', read: true,
      path: `/routing/table?table=${encodeURIComponent(table)}`,
    });
  }

  async testRoute(ip, src) {
    let qs = `ip=${encodeURIComponent(ip)}`;
    if (src) qs += `&src=${encodeURIComponent(src)}`;
    return this.call({ method: 'get', path: `/routing/test?${qs}` });
  }

  async getStaticRoutes() {
    return this.call({
      method: 'get', read: true,
      path: '/routing/routes',
    });
  }

  async createStaticRoute(data) {
    return this.call({
      method: 'post',
      path: '/routing/routes',
      body: data,
    });
  }

  async toggleStaticRoute({ routeId, enabled }) {
    return this.call({
      method: 'patch',
      path: `/routing/routes/${routeId}`,
      body: { enabled },
    });
  }

  async updateStaticRoute({ routeId, data }) {
    return this.call({
      method: 'patch',
      path: `/routing/routes/${routeId}`,
      body: data,
    });
  }

  async deleteStaticRoute({ routeId }) {
    return this.call({
      method: 'delete',
      path: `/routing/routes/${routeId}`,
    });
  }

  // ============================================================
  // NAT API — Source NAT (POSTROUTING)
  // ============================================================

  /**
   * Get the host network interfaces.
   * Used to select the outbound interface when creating a NAT rule.
   * @returns {{ interfaces: Array<{name: string}> }}
   */
  async getNatInterfaces() {
    return this.call({
      method: 'get', read: true,
      path: '/nat/interfaces',
    });
  }

  /**
   * Get the NAT rules.
   * @returns {{ rules: Array<object> }}
   */
  async getNatRules() {
    return this.call({
      method: 'get', read: true,
      path: '/nat/rules',
    });
  }

  /**
   * Create a NAT rule.
   * @param {object} data - { name, source, outInterface, type, toSource, comment }
   * @returns {{ rule: object }}
   */
  async createNatRule(data) {
    return this.call({
      method: 'post',
      path: '/nat/rules',
      body: data,
    });
  }

  /**
   * Update a NAT rule (replace all fields).
   * @param {{ ruleId: string, name, source, outInterface, type, toSource, comment }}
   * @returns {{ rule: object }}
   */
  async updateNatRule({ ruleId, ...updates }) {
    return this.call({
      method: 'patch',
      path: `/nat/rules/${ruleId}`,
      body: updates,
    });
  }

  /**
   * Enable or disable a NAT rule.
   * @param {{ ruleId: string, enabled: boolean }}
   * @returns {{ rule: object }}
   */
  async toggleNatRule({ ruleId, enabled }) {
    return this.call({
      method: 'patch',
      path: `/nat/rules/${ruleId}`,
      body: { enabled },
    });
  }

  /**
   * Delete a NAT rule.
   * @param {{ ruleId: string }}
   */
  async deleteNatRule({ ruleId }) {
    return this.call({
      method: 'delete',
      path: `/nat/rules/${ruleId}`,
    });
  }

  // ============================================================
  // Aliases API — Firewall Aliases (host / network / ipset / domain)
  // ============================================================

  /**
   * Get all aliases.
   * @returns {{ aliases: Array<object> }}
   */
  async getAliases() {
    return this.call({ method: 'get', read: true, path: '/aliases' });
  }

  async getClientGroups() {
    return this.call({ method: 'get', read: true, path: '/aliases/client-groups' });
  }

  async createClientGroup(data) {
    return this.call({ method: 'post', path: '/aliases', body: { ...data, type: 'client-group' } });
  }

  /**
   * Create an alias.
   * @param {{ name, type, entries?, description? }} data
   * @returns {{ alias: object }}
   */
  async createAlias(data) {
    return this.call({ method: 'post', path: '/aliases', body: data });
  }

  /**
   * Update an alias.
   * @param {{ id: string, name?, description?, entries? }}
   * @returns {{ alias: object }}
   */
  async updateAlias({ id, ...updates }) {
    return this.call({ method: 'patch', path: `/aliases/${id}`, body: updates });
  }

  /**
   * Delete an alias (for ipset, also destroy the kernel set).
   * @param {{ id: string }}
   */
  async deleteAlias({ id }) {
    return this.call({ method: 'delete', path: `/aliases/${id}` });
  }

  /**
   * Upload prefixes from a text file into an ipset alias.
   * @param {{ id: string, text: string }}  — text is one CIDR per line
   * @returns {{ alias: object }}
   */
  async uploadAliasFile({ id, text }) {
    return this.call({ method: 'post', path: `/aliases/${id}/upload`, body: { text } });
  }

  async getAliasEntries({ id }) {
    return this.call({ method: 'get', path: `/aliases/${id}/entries` });
  }

  /**
   * Trigger an immediate DNS re-resolution of a domain alias.
   * Returns as soon as the resolver has been woken — resolution itself is async.
   * @param {{ id: string }}
   */
  async refreshAlias({ id }) {
    return this.call({ method: 'post', path: `/aliases/${id}/refresh` });
  }

  /**
   * Start ipset generation through PrefixFetcher (async job).
   * @param {{ id: string, country?, asn?, asnList? }}
   * @returns {{ jobId: string }}
   */
  async generateAlias({ id, country, asn, asnList, autoRefresh }) {
    return this.call({
      method: 'post',
      path: `/aliases/${id}/generate`,
      body: { country, asn, asnList, autoRefresh },
    });
  }

  /**
   * Get the generation job status.
   * @param {{ id: string, jobId: string }}
   * @returns {{ status: 'running'|'done'|'error', entryCount?, error? }}
   */
  async getAliasJobStatus({ id, jobId }) {
    return this.call({ method: 'get', path: `/aliases/${id}/generate/${jobId}` });
  }

  // ============================================================
  // Firewall Rules API (Firewall → Rules, replaces the former PBR section)
  // ============================================================

  /** Host network interfaces for the Interface dropdown. */
  async getFirewallInterfaces() {
    return this.call({ method: 'get', read: true, path: '/firewall/interfaces' });
  }

  /** All firewall rules, sorted by order. */
  async getFirewallRules() {
    return this.call({ method: 'get', read: true, path: '/firewall/rules' });
  }

  /**
   * Create a firewall rule.
   * @param {{ name, interface?, protocol?, source, destination, action, gatewayId?, gatewayGroupId?, log?, comment? }} data
   */
  async createFirewallRule(data) {
    return this.call({ method: 'post', path: '/firewall/rules', body: data });
  }

  /**
   * Update a firewall rule (replace all fields).
   * @param {{ id: string, ...updates }}
   */
  async updateFirewallRule({ id, ...updates }) {
    return this.call({ method: 'patch', path: `/firewall/rules/${id}`, body: updates });
  }

  /**
   * Enable or disable a firewall rule.
   * @param {{ id: string, enabled: boolean }}
   */
  async toggleFirewallRule({ id, enabled }) {
    return this.call({ method: 'patch', path: `/firewall/rules/${id}`, body: { enabled } });
  }

  /**
   * Delete a firewall rule.
   * @param {{ id: string }}
   */
  async deleteFirewallRule({ id }) {
    return this.call({ method: 'delete', path: `/firewall/rules/${id}` });
  }

  /**
   * Move a rule up or down.
   * @param {{ id: string, direction: 'up'|'down' }}
   */
  async moveFirewallRule({ id, direction }) {
    return this.call({ method: 'post', path: `/firewall/rules/${id}/move`, body: { direction } });
  }

  async reorderFirewallRules(ids) {
    return this.call({ method: 'post', path: '/firewall/reorder', body: { ids } });
  }

  async getFirewallPending() {
    return this.call({ method: 'get', path: '/firewall/pending' });
  }

  async applyFirewallRules() {
    return this.call({ method: 'post', path: '/firewall/apply' });
  }

  async discardFirewallChanges() {
    return this.call({ method: 'post', path: '/firewall/discard' });
  }

  // ============================================================
  // Users API — multi-user management
  // ============================================================

  /** List all users. */
  async getUsers() {
    return this.call({ method: 'get', read: true, path: '/users' });
  }

  /** Create a new user. */
  async createUser({ username, password }) {
    return this.call({ method: 'post', path: '/users', body: { username, password } });
  }

  /** Delete a user by ID. */
  async deleteUser(id) {
    return this.call({ method: 'delete', path: `/users/${id}` });
  }

  /** Grant or revoke admin role for a user. */
  async setUserAdmin(id, admin) {
    return this.call({ method: 'post', path: `/users/${id}/set-admin`, body: { admin } });
  }

  /** Get the currently authenticated user. */
  async getCurrentUser() {
    return this.call({ method: 'get', path: '/users/me' });
  }

  // ============================================================
  // TOTP API
  // ============================================================

  /** Start TOTP setup — returns { secret, qr_uri, qr_png }. */
  async getTOTPSetup() {
    return this.call({ method: 'get', path: '/users/me/totp/setup' });
  }

  /** Confirm TOTP setup with a 6-digit code. */
  async enableTOTP({ code }) {
    return this.call({ method: 'post', path: '/users/me/totp/enable', body: { code } });
  }

  /** Disable TOTP — requires current TOTP code for confirmation. */
  async disableTOTP({ code }) {
    return this.call({ method: 'post', path: '/users/me/totp/disable', body: { code } });
  }

  /** Verify TOTP code during login (step 2 after password). */
  async verifyTOTP({ code }) {
    return this.callLocal({ method: 'post', path: '/auth/totp/verify', body: { code } });
  }

  // ============================================================
  // API Tokens — programmatic access
  // ============================================================

  /** List all API tokens for the current user. */
  async getApiTokens() {
    return this.call({ method: 'get', read: true, path: '/tokens' });
  }

  /**
   * Create a new API token.
   * @param {{ name: string }} data
   * @returns {{ token: object, raw_token: string }}
   * raw_token is shown ONCE — save it, it cannot be retrieved later.
   */
  async createApiToken({ name }) {
    return this.call({ method: 'post', path: '/tokens', body: { name } });
  }

  /**
   * Revoke (delete) an API token.
   * @param {{ id: string }}
   */
  async deleteApiToken({ id }) {
    return this.call({ method: 'delete', path: `/tokens/${id}` });
  }

  _systemApiBase() {
    const segs = window.location.pathname.split('/').filter(Boolean);
    return segs.length > 0
      ? `${window.location.origin}/${segs[0]}/api/system`
      : `${window.location.origin}/api/system`;
  }

  /**
   * Download full system backup. If password provided, file is AES-256-GCM encrypted.
   * Returns a Blob so the caller can trigger a file download.
   * @param {{ password?: string }}
   */
  async downloadSystemBackup({ password = '', includeMetrics = false } = {}) {
    const res = await this._fetch(`${this._systemApiBase()}/backup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password, includeMetrics }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: res.statusText }));
      throw new Error(err.message || res.statusText);
    }
    // Extract filename from Content-Disposition header.
    const cd = res.headers.get('Content-Disposition') || '';
    const match = cd.match(/filename[^;=\n]*=(['"]?)([^'"\n]+)\1/);
    const filename = match ? match[2] : (password ? 'cascade-backup.tar.gz.enc' : 'cascade-backup.tar.gz');
    const blob = await res.blob();
    return { blob, filename };
  }

  /**
   * Preview a backup file — returns physical interface names found in backup NAT rules
   * vs current server interfaces. Used to detect remapping needs before applying.
   * @param {{ file: File, password?: string }}
   */
  async previewSystemRestore({ file, password = '' }) {
    const form = new FormData();
    form.append('backup', file);
    if (password) form.append('password', password);
    const res = await this._fetch(`${this._systemApiBase()}/restore/preview`, { method: 'POST', body: form });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: res.statusText }));
      throw new Error(err.message || res.statusText);
    }
    return res.json();
  }

  /**
   * Restore from a backup file (plain .tar.gz or encrypted .tar.gz.enc).
   * @param {{ file: File, password?: string, ifaceMap?: Object }}
   */
  async restoreSystemBackup({ file, password = '', ifaceMap = null }) {
    const form = new FormData();
    form.append('backup', file);
    if (password) form.append('password', password);
    if (ifaceMap && Object.keys(ifaceMap).length > 0) form.append('ifaceMap', JSON.stringify(ifaceMap));
    const res = await this._fetch(`${this._systemApiBase()}/restore`, { method: 'POST', body: form });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: res.statusText }));
      throw new Error(err.message || res.statusText);
    }
    return res.json();
  }

  /**
   * List pre-restore auto-backups saved on the server.
   */
  async listSystemBackups() {
    return this.call({ method: 'get', read: true, path: '/system/backups' });
  }

  // ── Remote servers ──────────────────────────────────────────────────────────

  async getRemotes() {
    return this.call({ method: 'get', read: true, path: '/remotes/' });
  }

  /**
   * Add a remote server. Cascade will login with the credentials, obtain an API
   * token and store it. The password is never persisted.
   * @param {{ name: string, url: string, username: string, password: string }}
   */
  async addRemote({ name, url, username, password, totpCode, token, skipTlsVerify }) {
    const body = { name, url };
    if (skipTlsVerify) body.skipTlsVerify = true;
    if (token) {
      // Explicit-token mode — server validates and stores the token directly.
      body.token = token;
    } else {
      // Login mode — server logs in to obtain a token.
      body.username = username;
      body.password = password;
      if (totpCode) body.totpCode = totpCode;
    }
    // 422 = totp_required — not an error, returned as data to the caller.
    return this.call({ method: 'post', path: '/remotes/', body, allowStatus: [422] });
  }

  async updateRemote({ id, name, url, token, confirmTokenReuse }) {
    return this.call({
      method: 'patch',
      path: `/remotes/${encodeURIComponent(id)}`,
      body: { name, url, token: token || undefined, confirmTokenReuse },
    });
  }

  async deleteRemote({ id }) {
    return this.call({ method: 'delete', path: `/remotes/${id}` });
  }

  async testRemote({ id }) {
    return this.call({ method: 'post', path: `/remotes/${id}/test` });
  }

  /**
   * Call an API endpoint on a remote server via the proxy.
   * @param {{ remoteId: string, method: string, path: string, body?: any }}
   */
  async remoteCall({ remoteId, method, path, body }) {
    return this.call({ method, path: `/remotes/${remoteId}/proxy${path}`, body });
  }

  // ── Diagnostics ────────────────────────────────────────────────────────────

  // Ping host from the server that receives this call (local or via proxy).
  async ping({ host, count = 3, remoteId } = {}) {
    const body = { host, count };
    const path = '/diagnostics/ping';
    return remoteId
      ? this.remoteCall({ remoteId, method: 'post', path, body })
      : this.call({ method: 'post', path, body });
  }

  // ── Speed test ─────────────────────────────────────────────────────────────

  async speedtestRun(body) {
    return this.callLocal({ method: 'post', path: '/speedtest/run', body });
  }

  async speedtestGetResult(jobId) {
    return this.callLocal({ method: 'get', path: `/speedtest/result/${jobId}` });
  }

  async speedtestListResults() {
    return this.callLocal({ method: 'get', path: '/speedtest/results' });
  }

  async speedtestClearResults() {
    return this.callLocal({ method: 'delete', path: '/speedtest/results' });
  }

  async getWebAccess() {
    return this.call({ method: 'get', path: '/settings/web-access' });
  }

  async changeWebAccess(action, body) {
    return this.call({ method: 'post', path: `/settings/web-access/${action}`, body });
  }

  // ── Metrics ────────────────────────────────────────────────────────────────

  async getMetrics(signal) {
    return this.call({ method: 'get', read: true, path: '/metrics/', signal });
  }

  async getMetricsHistory({ key, period, signal }) {
    return this.call({ method: 'get', read: true, path: `/metrics/history?key=${encodeURIComponent(key)}&period=${period}`, signal });
  }

  async getMetricsGatewayDist({ key, period, signal }) {
    return this.call({ method: 'get', read: true, path: `/metrics/gateway-dist?key=${encodeURIComponent(key)}&period=${period}`, signal });
  }

}
