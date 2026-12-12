/**
 * Dashboard feature methods shared by both frontend entries.
 * Methods intentionally operate on the Vue instance passed as this.
 */
const emptyChartSeries = Object.freeze([]);
const gatewayStatusNames = ['Admin Down', 'Down', 'Degraded', 'Healthy'];
const newGatewaySeries = () => gatewayStatusNames.map(name => ({ name, data: [] }));
const emptyGatewaySeries = newGatewaySeries();
const liveStep = 5000;
const liveWindow = 300000;
const livePoints = liveWindow / liveStep;

export const dashboardMethods = {
async loadDashboard() {
      const generation = (this._dashboardLoadGeneration || 0) + 1;
      this._dashboardLoadGeneration = generation;
      const remote = this.activeRemoteId;
      const isCurrent = () => this.authenticated && this.activePage === 'dashboard'
        && this.activeRemoteId === remote && this._dashboardLoadGeneration === generation;
      if (this.dashLayoutState !== 'ready') this.dashLayoutState = 'loading';
      try {
        const res = await this.api.getDashboardWidgets();
        if (!isCurrent()) return;
        const saved = res.widgets || [];
        this.dashWidgets = saved.length > 0 ? saved : this.dashDefaultWidgets();
        this.dashLayoutState = 'ready';
      } catch {
        if (isCurrent() && this.dashLayoutState !== 'ready') this.dashLayoutState = 'error';
        return;
      }
      // Pre-load NAT + aliases data (aliases needed to resolve sourceAliasId names)
      if (this.natRules.length === 0) this.loadNatRules();
      if (this.dnatRules.length === 0) this.loadDnatRules();
      if (this.aliases.length === 0) this.loadAliases();
      // Restore the chart periods before requesting history for this layout.
      for (const w of this.dashWidgets) {
        if (w.type !== 'monitoring') continue;
        const period = w.period || '5m';
        if (period !== (this.metricsWidgetPeriod[w.id] || '5m')) {
          for (const key of w.graphs || []) this.metricsClearGraph(w.id, key);
        }
        this.$set(this.metricsWidgetPeriod, w.id, period);
      }
      this.metricsRefreshHistory();
      await this.dashRebuildGrid();
    },

dashRebuildGrid() {
      if (this.$options?.componentDashboard) {
        this.dashGridRevision++;
        return;
      }
      const generation = this._dashboardLoadGeneration;
      return this.$nextTick(() => {
        if (generation === this._dashboardLoadGeneration) this.dashInitGrid();
      });
    },

dashInitGrid(element, createGrid) {
      this.dashDestroyGrid();
      const el = element || document.getElementById('dashboard-grid');
      if (!el) return;

      // Responsive GridStack teardown can leave gs-1 classes and compact DOM
      // attributes behind. Rehydrate every item from the persisted Vue model
      // before init so a mobile-first session restores the desktop layout.
      el.className = 'grid-stack';
      el.style.cssText = '';
      for (const widget of this.dashWidgets) {
        const item = el.querySelector(`[gs-id="${widget.id}"]`);
        if (!item) continue;
        item.className = 'grid-stack-item';
        item.style.cssText = '';
        item.setAttribute('gs-x', widget.x);
        item.setAttribute('gs-y', widget.y);
        item.setAttribute('gs-w', widget.w);
        item.setAttribute('gs-h', widget.h);
        const content = item.querySelector('.grid-stack-item-content');
        if (content) content.style.cssText = '';
      }

      // GridStack auto-adopts existing .grid-stack-item children rendered by Vue v-for.
      // FIX: GridStack fires 'change' synchronously during init() before all items are placed,
      // which would cause dashSaveLayout to overwrite correct positions with wrong ones.
      // We use a flag to suppress saves during init and enable them after a short delay.
      this._dashSaveEnabled = false;
      const init = createGrid || ((options, target) => GridStack.init(options, target));
      const grid = init({
        column: 12,
        columnOpts: {
          breakpointForWindow: true,
          breakpoints: [{ w: 1023, c: 1, layout: 'list' }],
        },
        cellHeight: 60,
        margin: 8,
        animate: true,
        float: true,
        disableDrag: this.isCompactViewport,
        disableResize: this.isCompactViewport,
        draggable: { handle: '.dash-card-header' },
        resizable: { handles: 'se' },
      }, el);

      grid.on('change', event => {
        // Native controls in widgets also dispatch a bubbling change event.
        if (event.target !== el) return;
        if (this.dashGrid === grid && this._dashSaveEnabled && !this.isCompactViewport) this.dashSaveLayout(grid);
      });
      this.dashGrid = grid;

      // Enable saving after GridStack's init-time change events have all fired
      this._dashGridTimer = setTimeout(() => {
        if (this.dashGrid !== grid) return;
        this._dashSaveEnabled = true;
        this.dashInitResizeObservers();
      }, 300);

      if (this.dashWidgets.some(w => w.type === 'server-info')) {
        this.loadSystemInfo();
      }
    },

dashDestroyGrid() {
      if (this._dashGridTimer) clearTimeout(this._dashGridTimer);
      this._dashGridTimer = null;
      this._dashSaveEnabled = false;
      const grid = this.dashGrid;
      this.dashGrid = null;
      this._dashResizeObs?.disconnect();
      this._dashResizeObs = null;
      grid?.destroy(false);
    },

dashResetServerData() {
      // Finish a pending period edit while the API still targets this server.
      this.metricsFlushPeriodSave();
      this._serverSelectionGeneration = (this._serverSelectionGeneration || 0) + 1;
      this._dashboardLoadGeneration = (this._dashboardLoadGeneration || 0) + 1;
      this.dashDestroyGrid();
      this.dashLayoutState = 'loading';
      this.dashWidgets = [];
      this.dashShowAddMenu = false;
      this.dashSystemInfo = null;
      this.systemInfoPromise = null;
      this.dashPeersState = {};
      this.natRulesLoading = false;
      this.dnatLoading = false;
      this.aliasesLoading = false;
      this.metricsConfigWidget = null;
      this.metricsWidgetPeriod = {};
      this.metricsChartHeights = {};
      this._chartOptionsCache = {};
      this.metricsResetServerData();
    },

dashInitResizeObservers() {
      if (this._dashResizeObs) {
        this._dashResizeObs.disconnect();
        this._dashResizeObs = null;
      }
      const grid = document.getElementById('dashboard-grid');
      if (!grid) return;

      const obs = new ResizeObserver(entries => {
        for (const entry of entries) {
          const gsItem = entry.target.closest('[gs-id]');
          const widgetId = gsItem ? gsItem.getAttribute('gs-id') : null;
          const widget = widgetId ? this.dashWidgets.find(w => w.id === widgetId) : null;
          if (widget && widget.type === 'monitoring') {
            // The body content box already excludes its padding and the card header.
            const height = Math.max(0, entry.contentRect.height);
            if (!this.metricsChartHeights) this.$set(this, 'metricsChartHeights', {});
            if (this.metricsChartHeights[widgetId] !== height) this.$set(this.metricsChartHeights, widgetId, height);
          }
        }
      });

      grid.querySelectorAll('.monitoring-body').forEach(body => obs.observe(body));
      this._dashResizeObs = obs;
    },

dashAdjustFontScale(widgetId, delta) {
      const idx = this.dashWidgets.findIndex(w => w.id === widgetId);
      if (idx === -1) return;
      const w = this.dashWidgets[idx];
      const current = w.fontScale || 1.0;
      const next = Math.round(Math.max(0.5, Math.min(2.0, current + delta)) * 10) / 10;
      this.dashWidgets.splice(idx, 1, { ...w, fontScale: next });
      this.api.putDashboardWidgets(this.dashWidgets).catch(console.error);
    },

dashDefaultWidgets() {
      return [
        { id: 'w-server-info',   type: 'server-info',   x: 0, y: 0, w: 4, h: 4 },
        { id: 'w-gateways',      type: 'gateways',       x: 4, y: 0, w: 4, h: 4 },
        { id: 'w-output-traffic', type: 'monitoring',     x: 8, y: 0, w: 4, h: 4, graphs: [], title: 'Output Traffic', period: '5m' },
        { id: 'w-interfaces',    type: 'interfaces',     x: 0, y: 4, w: 6, h: 5 },
        { id: 'w-peers',         type: 'peers',          x: 6, y: 4, w: 6, h: 9 },
        { id: 'w-peers-summary', type: 'peers-summary',  x: 0, y: 9, w: 3, h: 4 },
        { id: 'w-traffic',       type: 'traffic',        x: 3, y: 9, w: 3, h: 4 },
      ];
    },

dashSaveLayout(grid) {
      const items = grid.save(false);
      const widgets = (items || []).map(item => {
        const existing = this.dashWidgets.find(w => w.id === item.id);
        // Preserve all extra fields (graphs, fontScale, etc.) alongside GridStack geometry
        return Object.assign({}, existing || {}, {
          id: item.id,
          type: existing ? existing.type : item.id.replace('w-', ''),
          x: item.x, y: item.y, w: item.w, h: item.h,
        });
      });
      this.dashWidgets = widgets;
      this.api.putDashboardWidgets(widgets).catch(console.error);
    },

dashWidgetLabel(type) {
      const t = this.dashAvailableWidgetTypes.find(x => x.type === type);
      return t ? t.label : type;
    },

dashAddWidget(type) {
      const id = 'w-' + type + '-' + Date.now();
      const bottom = this.dashWidgets.reduce((end, widget) => Math.max(end, widget.y + widget.h), 0);
      const newW = { id, type, x: 0, y: bottom, w: 4, h: 4 };
      this.dashWidgets.push(newW);
      this.api.putDashboardWidgets(this.dashWidgets).catch(console.error);
      this.$nextTick(() => {
        if (!this.dashGrid) return;
        // Vue has rendered the new item; tell GridStack to adopt it
        const el = document.querySelector(`[gs-id="${id}"]`);
        if (el) {
          const saving = this._dashSaveEnabled;
          this._dashSaveEnabled = false;
          try {
            this.dashGrid.makeWidget(el);
          } finally {
            this._dashSaveEnabled = saving;
          }
          // Observe the new widget for resize scaling
          if (this._dashResizeObs) {
            const content = el.querySelector('.monitoring-body');
            if (content) this._dashResizeObs.observe(content);
          }
        }
        if (type === 'server-info') this.loadSystemInfo();
      });
    },

dashRemoveWidget(id) {
      const idx = this.dashWidgets.findIndex(w => w.id === id);
      if (idx === -1) return;
      const el = this.dashGrid?.el?.querySelector(`[gs-id="${id}"]`);
      const body = el?.querySelector('.monitoring-body');
      if (body) this._dashResizeObs?.unobserve(body);
      // Vue removes the DOM node and this method persists the new layout.
      if (el) this.dashGrid.removeWidget(el, false, false);
      this.dashClearWidgetState(this.dashWidgets[idx]);
      this.dashWidgets.splice(idx, 1);
      this.api.putDashboardWidgets(this.dashWidgets).catch(console.error);
    },

dashClearWidgetState(widget) {
      if (widget.type === 'peers') this.$delete(this.dashPeersState, widget.id);
      if (widget.type !== 'monitoring') return;
      for (const key of widget.graphs || []) this.metricsClearGraph(widget.id, key);
      this.$delete(this.metricsWidgetPeriod, widget.id);
      this.$delete(this.metricsChartHeights, widget.id);
    },

dashResetLayout() {
      this._dashboardLoadGeneration = (this._dashboardLoadGeneration || 0) + 1;
      clearTimeout(this._metricsPeriodSaveTimer);
      this._metricsPeriodSaveTimer = null;
      this.dashDestroyGrid();
      for (const widget of this.dashWidgets) this.dashClearWidgetState(widget);
      const defaults = this.dashDefaultWidgets();
      this.dashWidgets = defaults;
      this.api.putDashboardWidgets(defaults).catch(console.error);
      this.dashRebuildGrid();
    },

async loadSystemInfo() {
      if (this.systemInfoPromise) return this.systemInfoPromise;
      const promise = (async () => {
        try {
          const info = await this.api.getSystemInfo();
          if (this.systemInfoPromise === promise) this.dashSystemInfo = info;
        } catch {
          // System information is refreshed by the dashboard poller.
        }
      })();
      this.systemInfoPromise = promise;
      try {
        return await promise;
      } finally {
        if (this.systemInfoPromise === promise) this.systemInfoPromise = null;
      }
    },

    // ── Monitoring widget methods ──────────────────────────────────────────────

metricsStartPoller() {
      if (!this._metricsVisibilityHandler) {
        this._metricsVisibilityHandler = () => {
          if (document.hidden) this.metricsStopPoller();
          else {
            this.metricsStartPoller();
            this.metricsRefreshHistory();
          }
        };
        document.addEventListener('visibilitychange', this._metricsVisibilityHandler);
      }
      if (!this.metricsCanPoll() || this.metricsPoller) return;
      this.metricsPoller = setInterval(() => this.metricsTick(), liveStep);
      this.metricsTick();
      this._metricsHistoryPoller = setInterval(() => this.metricsRefreshHistory(), 30000);
    },

metricsResetServerData() {
      this.metricsStopPoller();
      this.metricsSnapshot = null;
      this.metricsHistory = {};
      this.metricsGatewayDist = {};
      this.metricsGatewaySeriesCache = {};
      this.metricsAreaSeriesCache = {};
    },

metricsStopPoller() {
      this._metricsScope?.controller.abort();
      this._metricsScope = null;
      this.metricsTickPromise = null;
      if (this.metricsPoller) {
        clearInterval(this.metricsPoller);
        this.metricsPoller = null;
      }
      if (this._metricsHistoryPoller) {
        clearInterval(this._metricsHistoryPoller);
        this._metricsHistoryPoller = null;
      }
    },

metricsCanPoll() {
      return this.authenticated === true && this.activePage === 'dashboard' && !document.hidden;
    },

metricsGetScope() {
      const current = this._metricsScope;
      if (current && current.server === this.activeRemoteId) return current;
      current?.controller.abort();
      return this._metricsScope = {
        server: this.activeRemoteId,
        controller: new AbortController(),
        history: new Map(),
      };
    },

metricsScopeCurrent(scope) {
      return !scope.controller.signal.aborted && this._metricsScope === scope
        && scope.server === this.activeRemoteId && this.metricsCanPoll();
    },

metricsRefreshHistory(widgets = this.dashWidgets) {
      const monitoring = widgets.filter(w => w.type === 'monitoring' && w.graphs?.length);
      if (!monitoring.length || this.metricsSnapshot?.historyEnabled === false
          || !this.metricsCanPoll()) return;
      const scope = this.metricsGetScope();
      scope.historyDeferred = Boolean(this.metricsConfigWidget);
      if (scope.historyDeferred) return;
      const pending = new Set();
      for (const w of monitoring) {
        const period = this.metricsWidgetPeriod[w.id] || '5m';
        for (const key of w.graphs) pending.add(this.metricsHistoryRequest(scope, key, period));
      }
      return Promise.all(pending);
    },

async metricsTick() {
      if (this.metricsConfigWidget || !this.metricsCanPoll()) return;
      if (this.metricsTickPromise) return this.metricsTickPromise;
      const promise = this._metricsTickNow(this.metricsGetScope());
      this.metricsTickPromise = promise;
      try {
        return await promise;
      } finally {
        if (this.metricsTickPromise === promise) this.metricsTickPromise = null;
      }
    },

async _metricsTickNow(scope) {
      try {
        const snap = await this.api.getMetrics(scope.controller.signal);
        if (!this.metricsScopeCurrent(scope) || this.metricsConfigWidget) return;
        const historyDisabled = this.metricsSnapshot?.historyEnabled === false;
        if (snap) snap.frontend = { resourcePollSkipped: this.resourcePollSkipped };
        this.metricsSnapshot = snap;
        if (!snap) return;
        this.metricsPruneUnavailableGraphs(snap);

        // Append to rolling buffers for realtime (5m) widgets
        const now = Math.floor(Date.now() / liveStep) * liveStep;
        const sampled = new Map();
        for (const w of this.dashWidgets) {
          if (w.type !== 'monitoring' || (this.metricsWidgetPeriod[w.id] || '5m') !== '5m') continue;
          for (const key of (w.graphs || [])) {
            if (!sampled.has(key)) sampled.set(key, this.metricsValueFromSnap(snap, key));
            const value = sampled.get(key);
            if (value === null) continue;
            const previous = this.metricsHistory[`${w.id}:${key}`] || [];
            const points = previous.filter(p => p.x > now - liveWindow && p.x !== now);
            points.push({ x: now, y: Math.round(value * 100) / 100 });
            this.metricsStoreHistory(w.id, key, points.slice(-livePoints));
          }
        }
        if (historyDisabled && snap.historyEnabled !== false) this.metricsRefreshHistory();
      } catch (e) { /* non-fatal */ }
    },

metricsPruneUnavailableGraphs(snap) {
      // The first snapshot may be empty while the collector or gateway inventory loads.
      const interfaces = snap.interfaces?.length ? new Set(snap.interfaces) : null;
      const gateways = this.gatewaysLoaded ? new Set(this.gateways.map(gateway => gateway.id)) : null;
      const valid = key => {
        if (key.startsWith('net:')) return !interfaces || interfaces.has(key.slice(4, key.lastIndexOf(':')));
        if (key.startsWith('gateway:')) return !gateways || gateways.has(key.slice(8));
        return key === 'cpu' || key === 'mem';
      };
      let changed = false;
      const widgets = this.dashWidgets.map(widget => {
        if (widget.type !== 'monitoring' || !widget.graphs?.length) return widget;
        const graphs = widget.graphs.filter(valid);
        if (graphs.length === widget.graphs.length) return widget;
        changed = true;
        for (const key of widget.graphs) {
          if (!valid(key)) this.metricsClearGraph(widget.id, key);
        }
        return { ...widget, graphs };
      });
      if (!changed) return;
      this.dashWidgets = widgets;
      this.api.putDashboardWidgets(widgets, 'dashboard').catch(console.error);
    },

metricsClearGraph(widgetId, key) {
      const cacheKey = `${widgetId}:${key}`;
      this.$delete(this.metricsHistory, cacheKey);
      this.$delete(this.metricsGatewayDist, cacheKey);
      this.$delete(this.metricsGatewaySeriesCache, cacheKey);
      this.$delete(this.metricsAreaSeriesCache, cacheKey);
      if (!this._chartOptionsCache) return;
      for (const optionKey of Object.keys(this._chartOptionsCache)) {
        if (optionKey.startsWith(cacheKey + ':')) delete this._chartOptionsCache[optionKey];
      }
    },

metricsValueFromSnap(snap, key) {
      if (!snap) return null;
      if (key === 'cpu') return snap.cpu ?? null;
      if (key === 'mem') return snap.mem ?? null;
      if (key.startsWith('net:')) {
        const [, iface, dir] = key.split(':');
        return snap.net?.[iface]?.[dir === 'rx' ? 'rxMbps' : 'txMbps'] ?? null;
      }
      if (key.startsWith('gateway:')) {
        const id = key.slice(8);
        return snap.gateways?.[id] ?? null;
      }
      return null;
    },

metricsKeyLabel(key) {
      if (key === 'cpu') return 'CPU %';
      if (key === 'mem') return 'RAM %';
      if (key.startsWith('net:')) {
        const [, iface, dir] = key.split(':');
        const ti = (this.tunnelInterfaces || []).find(t => t.id === iface);
        const label = ti && ti.name ? `${ti.name} (${iface})` : iface;
        return `${label} ${dir.toUpperCase()}`;
      }
      if (key.startsWith('gateway:')) {
        const id = key.slice(8);
        const gw = (this.gateways || []).find(g => g.id === id);
        return gw ? gw.name : id;
      }
      return key;
    },

metricsHistoryRequest(scope, key, period) {
      const id = JSON.stringify([key, period]);
      if (!scope.history.has(id)) {
        const request = this.metricsLoadSeries(scope, key, period).finally(() => scope.history.delete(id));
        scope.history.set(id, request);
      }
      return scope.history.get(id);
    },

async metricsLoadSeries(scope, key, period) {
      const distribution = key.startsWith('gateway:') && period !== '5m';
      const method = distribution ? 'getMetricsGatewayDist' : 'getMetricsHistory';
      try {
        const res = await this.api[method]({ key, period, signal: scope.controller.signal });
        if (!this.metricsScopeCurrent(scope) || this.metricsSnapshot?.historyEnabled === false) return;
        const samples = distribution ? res.buckets || []
          : (res.points || []).map(([x, y]) => ({ x, y: Math.round(y * 100) / 100 }));
        const cutoff = Date.now() - liveWindow;
        for (const w of this.dashWidgets) {
          if (w.type !== 'monitoring' || !w.graphs?.includes(key) || (this.metricsWidgetPeriod[w.id] || '5m') !== period) continue;
          const cacheKey = `${w.id}:${key}`;
          if (distribution) {
            const previous = this.metricsGatewayDist[cacheKey];
            if (previous?.length === samples.length
                && samples.every((bucket, i) => bucket.every((value, j) => previous[i][j] === value))) continue;
            this.$set(this.metricsGatewayDist, cacheKey, samples);
            this._updateGatewaySeriesCache(w.id, key);
          } else if (period === '5m') {
            // Prefer server samples for matching time buckets and retain browser-only points.
            const merged = new Map((this.metricsHistory[cacheKey] || []).map(point => [point.x, point]));
            for (const point of samples) merged.set(point.x, point);
            const points = [...merged.values()].filter(p => p.x > cutoff).sort((a, b) => a.x - b.x).slice(-livePoints);
            if (points.length) this.metricsStoreHistory(w.id, key, points);
          } else {
            this.metricsStoreHistory(w.id, key, samples);
          }
        }
      } catch (e) { /* Preserve existing samples on failure. */ }
    },

metricsStoreHistory(widgetId, key, points) {
      const cacheKey = `${widgetId}:${key}`;
      const previous = this.metricsHistory[cacheKey];
      if (previous?.length === points.length
          && points.every((point, i) => point.x === previous[i].x && point.y === previous[i].y)) return;
      this.$set(this.metricsHistory, cacheKey, points);
      if (key.startsWith('gateway:')) this._updateGatewaySeriesCache(widgetId, key);
      else this._updateAreaSeriesCache(widgetId, key);
    },

metricsGatewayTooltipFormatter(widgetId) {
      const period = this.metricsWidgetPeriod[widgetId] || '5m';
      if (period === '5m') {
        // Each tick is exactly one status — show name, hide zero series
        return function(v, opts) {
          if (!v) return undefined; // hide zero-value series from tooltip
          return opts.w.config.series[opts.seriesIndex].name;
        };
      }
      return function(v) { return v + '%'; };
    },

    // Returns cached series for gateway bar chart. Stable reference → ApexCharts skips re-render
    // when data hasn't changed. Cache is updated only in _updateGatewaySeriesCache.

metricsGetGatewayStackedSeries(widgetId, key) {
      const series = this.metricsGatewaySeriesCache[`${widgetId}:${key}`];
      // Stacked bars require at least one series even while history is loading.
      return series?.length ? series : emptyGatewaySeries;
    },

    // Builds 4 stacked series and stores in cache. Call whenever underlying data changes.

_updateGatewaySeriesCache(widgetId, key) {
      const period = this.metricsWidgetPeriod[widgetId] || '5m';
      const series = newGatewaySeries();
      const [adminDown, down, degraded, healthy] = series;

      if (period === '5m') {
        const buf = this.metricsHistory[`${widgetId}:${key}`] || [];
        for (const p of buf) {
          const v = Math.round(p.y);
          healthy.data.push(  { x: p.x, y: v >= 3 ? 1 : 0 });
          degraded.data.push( { x: p.x, y: v === 2 ? 1 : 0 });
          down.data.push(     { x: p.x, y: v === 1 ? 1 : 0 });
          adminDown.data.push({ x: p.x, y: v <= 0 ? 1 : 0 });
        }
      } else {
        const dist = this.metricsGatewayDist[`${widgetId}:${key}`] || [];
        for (const b of dist) {
          const [ts, h, d, dn, ad] = b;
          const total = h + d + dn + ad || 1;
          healthy.data.push(  { x: ts, y: Math.round(h  / total * 100) });
          degraded.data.push( { x: ts, y: Math.round(d  / total * 100) });
          down.data.push(     { x: ts, y: Math.round(dn / total * 100) });
          adminDown.data.push({ x: ts, y: Math.round(ad / total * 100) });
        }
      }
      this.$set(this.metricsGatewaySeriesCache, `${widgetId}:${key}`, series);
    },

metricsOnPeriodChange(widgetId, period) {
      const list = this.dashWidgets;
      const idx = list.findIndex(w => w.id === widgetId);
      if (idx === -1 || (this.metricsWidgetPeriod[widgetId] || '5m') === period) return;
      // Persist period into widget layout so it survives page refresh.
      // Debounced: rapid switching won't fire multiple concurrent PUT requests.
      const updated = { ...list[idx], period };
      list.splice(idx, 1, updated);
      this.$set(this.metricsWidgetPeriod, widgetId, period);
      clearTimeout(this._metricsPeriodSaveTimer);
      this._metricsPeriodSaveTimer = setTimeout(() => this.metricsFlushPeriodSave(), 500);
      // Clear existing buffer so chart doesn't mix realtime and history points
      for (const key of updated.graphs || []) this.metricsClearGraph(widgetId, key);
      return this.metricsRefreshHistory([updated]);
    },

metricsFlushPeriodSave() {
      if (!this._metricsPeriodSaveTimer) return;
      clearTimeout(this._metricsPeriodSaveTimer);
      this._metricsPeriodSaveTimer = null;
      if (this.authenticated) this.api.putDashboardWidgets(this.dashWidgets, 'dashboard').catch(console.error);
    },

    // Builds series wrapper for area charts; call whenever underlying data changes.
    // Always replaces with $set so ApexCharts detects the change and re-renders.
    // Chart options are stable via _chartOptionsCache, so this does not cause re-init.

_updateAreaSeriesCache(widgetId, key) {
      const cacheKey = `${widgetId}:${key}`;
      const period = this.metricsWidgetPeriod[widgetId] || '5m';
      const buf = this.metricsHistory[cacheKey] || [];
      this.$set(this.metricsAreaSeriesCache, cacheKey, [
        { name: this.metricsKeyLabel(key), data: buf.flatMap((p, i) => period === '5m' && i && p.x - buf[i-1].x > 2 * liveStep
          ? [{ x: buf[i-1].x + liveStep, y: null }, p] : [p]) },
      ]);
    },

metricsChartHeight(widgetId) {
      const widget = this.dashWidgets.find(w => w.id === widgetId);
      const count = Math.max(1, widget?.graphs?.length || 0);
      const available = this.metricsChartHeights[widgetId] ?? 90;
      const height = Math.floor((available - 8 * (count - 1)) / count);
      return Math.max(count <= 2 ? 1 : 90, height);
    },

metricsGetCachedAreaSeries(widgetId, key) {
      return this.metricsAreaSeriesCache[`${widgetId}:${key}`] || emptyChartSeries;
    },

metricsWidgetSeries(widgetId, key) {
      return key.startsWith('gateway:') ? this.metricsGetGatewayStackedSeries(widgetId, key)
        : this.metricsGetCachedAreaSeries(widgetId, key);
    },

metricsWidgetChartOptions(widgetId, key) {
      if (!key.startsWith('gateway:')) return this.metricsAreaChartOptions(widgetId, key);
      const period = this.metricsWidgetPeriod[widgetId] || '5m';
      const theme = this.theme === 'dark' ? 'dark' : 'light';
      const cacheKey = `${widgetId}:${key}:${period}:${theme}`;
      if (!this._chartOptionsCache) this._chartOptionsCache = {};
      return this._chartOptionsCache[cacheKey] ||= {
        chart: { parentHeightOffset: 0, id: widgetId + '_' + key, type: 'bar', stacked: true, stackType: '100%', animations: { enabled: false }, toolbar: { show: false }, zoom: { allowMouseWheelZoom: false }, background: 'transparent' },
        plotOptions: { bar: { columnWidth: '95%', borderRadius: 0 } },
        colors: ['#9ca3af', '#ef4444', '#eab308', '#22c55e'],
        dataLabels: { enabled: false },
        legend: { show: false },
        xaxis: { type: 'datetime', labels: { show: period !== '5m', datetimeUTC: false, style: { fontSize: '9px', colors: theme === 'dark' ? '#a3a3a3' : '#9ca3af' } }, axisBorder: { show: false }, axisTicks: { show: false }, tooltip: { enabled: false } },
        yaxis: { min: 0, max: 100, labels: { show: false } },
        grid: { borderColor: theme === 'dark' ? '#404040' : '#f0f0f0', padding: { left: 0, right: 0, top: 0 } },
        tooltip: { fixed: { enabled: true, position: 'topRight', offsetX: -12, offsetY: 8 }, x: { format: 'HH:mm:ss' }, y: { formatter: this.metricsGatewayTooltipFormatter(widgetId) }, theme },
        theme: { mode: theme },
      };
    },

    // Returns stable chart options object for area charts.
    // Keyed by all fields that affect the options so changes (theme, period, color) get fresh object.

metricsAreaChartOptions(widgetId, key) {
      const formatNetworkRate = key.startsWith('net:')
        ? (value) => this.formatBitRate(value == null ? value : value * 1e6)
        : undefined;
      const w = this.dashWidgets.find(w => w.id === widgetId);
      const period = this.metricsWidgetPeriod[widgetId] || '5m';
      const color = (w && w.graphColors && w.graphColors[key]) || '#22d3ee';
      const ck = `${widgetId}:${key}:${period}:${this.theme}:${color}`;
      if (!this._chartOptionsCache) this._chartOptionsCache = {};
      if (!this._chartOptionsCache[ck]) {
        this._chartOptionsCache[ck] = {
          chart: { ...(this.dashWidgets.some(widget => widget.id === widgetId) ? { parentHeightOffset:0 } : {}), id: widgetId+'_'+key, type:'area', animations:{ enabled:false }, toolbar:{ show:false }, zoom:{ allowMouseWheelZoom:false }, sparkline:{ enabled:false }, background:'transparent' },
          colors: [color],
          stroke: { curve:'smooth', width:2 },
          markers: { size: 0 },
          dataLabels: { enabled: false },
          fill: { type:'gradient', gradient:{ shadeIntensity:1, opacityFrom:0.4, opacityTo:0.05 } },
          xaxis: { type:'datetime', labels:{ show: period !== '5m', datetimeUTC:false, style:{ fontSize:'9px', colors: this.theme==='dark'?'#a3a3a3':'#9ca3af' } }, axisBorder:{ show:false }, axisTicks:{ show:false }, tooltip:{ enabled:false } },
          yaxis: {
            min: 0,
            labels: {
              formatter: formatNetworkRate,
              show: true,
              align: 'left',
              padding: 6,
              minWidth: 0,
              maxWidth: 100,
              style: { fontSize: '9px', colors: this.theme === 'dark' ? '#a3a3a3' : '#9ca3af' },
            },
          },
          grid: { borderColor: this.theme==='dark'?'#404040':'#f0f0f0', padding:{ left:0, right:0, top:0 } },
          tooltip: { ...(formatNetworkRate ? { y: { formatter: formatNetworkRate } } : {}), fixed:{ enabled:true, position:'topRight', offsetX:-12, offsetY:8 }, x:{ format:'HH:mm:ss' }, theme: this.theme==='dark'?'dark':'light' },
          theme: { mode: this.theme==='dark'?'dark':'light' },
        };
      }
      return this._chartOptionsCache[ck];
    },

metricsCloseConfig() {
      this.metricsConfigWidget = null;
      this.metricsTick();
      if (this._metricsScope?.historyDeferred) return this.metricsRefreshHistory();
    },

metricsOpenConfig(widgetId) {
      // Monitoring configuration belongs to Dashboard, including saves after navigation.
      const list = this.dashWidgets;
      const w = list.find(w => w.id === widgetId);
      if (!w) return;
      this.metricsConfigWidget = widgetId;
      this.metricsConfigDraft = [...(w.graphs || [])];
      this.metricsColorDraft = Object.assign({}, w.graphColors || {});
      this.metricsTitleDraft = w.title || '';
    },

metricsToggleGraph(key) {
      const idx = this.metricsConfigDraft.indexOf(key);
      if (idx === -1) this.metricsConfigDraft.push(key);
      else this.metricsConfigDraft.splice(idx, 1);
    },

metricsSaveConfig() {
      const widgetId = this.metricsConfigWidget;
      const page = 'dashboard';
      const list = this.dashWidgets;
      const idx = list.findIndex(w => w.id === widgetId);
      if (idx === -1) return;
      const title = this.metricsTitleDraft.trim() || '';
      const w = { ...list[idx], graphs: [...this.metricsConfigDraft], graphColors: { ...this.metricsColorDraft }, title };
      const previous = list[idx].graphs || [];
      for (const key of previous) {
        if (!w.graphs.includes(key)) this.metricsClearGraph(widgetId, key);
      }
      list.splice(idx, 1, w);
      this.api.putDashboardWidgets(this.dashWidgets, page).catch(console.error);
      const deferred = this.metricsCloseConfig();
      return deferred || this.metricsRefreshHistory([{ ...w, graphs: w.graphs.filter(key => !previous.includes(key)) }]);
    },

    // ── Diagnostics page ─────────────────────────────────────────────────────

dashTimeShort(ts) {
      if (!ts) return '';
      const sec = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
      if (sec < 0) return '';
      if (sec < 60) return sec + 's';
      if (sec < 3600) return Math.floor(sec / 60) + 'm';
      if (sec < 86400) return Math.floor(sec / 3600) + 'h';
      return Math.floor(sec / 86400) + 'd';
    },

dashFmtBytes(bytes) {
      if (!bytes || bytes === 0) return '0 B';
      const units = ['B', 'KB', 'MB', 'GB', 'TB'];
      const i = Math.floor(Math.log(bytes) / Math.log(1024));
      return (bytes / Math.pow(1024, i)).toFixed(i > 0 ? 1 : 0) + ' ' + units[Math.min(i, units.length - 1)];
    },

    // Returns (or lazily creates) reactive per-widget peers filter state

dashPeersGetState(widgetId) {
      if (!this.dashPeersState[widgetId]) {
        const widget = this.dashWidgets.find(w => w.id === widgetId) || {};
        this.$set(this.dashPeersState, widgetId, {
          iface: widget.peerFilter || '',
          sort: widget.peerSort || 'name',
        });
      }
      return this.dashPeersState[widgetId];
    },

dashPeersViewDirty(widgetId) {
      const state = this.dashPeersGetState(widgetId);
      const widget = this.dashWidgets.find(w => w.id === widgetId) || {};
      return state.iface !== (widget.peerFilter || '') ||
        state.sort !== (widget.peerSort || 'name');
    },

async dashSavePeersView(widgetId) {
      const state = this.dashPeersGetState(widgetId);
      const idx = this.dashWidgets.findIndex(w => w.id === widgetId);
      if (idx === -1) return;
      const updated = {
        ...this.dashWidgets[idx],
        peerFilter: state.iface || '',
        peerSort: state.sort || 'name',
      };
      const widgets = [...this.dashWidgets];
      widgets.splice(idx, 1, updated);
      const selection = this._serverSelectionGeneration;
      try {
        await this.api.putDashboardWidgets(widgets);
        if (selection !== this._serverSelectionGeneration) return;
        this.dashWidgets.splice(idx, 1, updated);
        this.showToast('Peers view saved', 'success');
      } catch (err) {
        if (selection !== this._serverSelectionGeneration) return;
        this.showToast(`Failed to save peers view: ${err.message}`, 'error');
      }
    },

async dashResetPeersView(widgetId) {
      this.$set(this.dashPeersState, widgetId, { iface: '', sort: 'name' });
      const idx = this.dashWidgets.findIndex(w => w.id === widgetId);
      if (idx === -1) return;
      const updated = { ...this.dashWidgets[idx] };
      delete updated.peerFilter;
      delete updated.peerSort;
      const widgets = [...this.dashWidgets];
      widgets.splice(idx, 1, updated);
      const selection = this._serverSelectionGeneration;
      try {
        await this.api.putDashboardWidgets(widgets);
        if (selection !== this._serverSelectionGeneration) return;
        this.dashWidgets.splice(idx, 1, updated);
        this.showToast('Peers view reset', 'success');
      } catch (err) {
        if (selection !== this._serverSelectionGeneration) return;
        this.showToast(`Failed to reset peers view: ${err.message}`, 'error');
      }
    },

    // Returns filtered + sorted peers for a given widget

dashFilteredPeers(widgetId) {
      const s = this.dashPeersGetState(widgetId);
      let peers = this.allPeers;
      if (s.iface === '__clients__') {
        peers = peers.filter(p => p.peerType !== 'interconnect');
      } else if (s.iface === '__s2s__') {
        peers = peers.filter(p => p.peerType === 'interconnect');
      } else if (s.iface) {
        peers = peers.filter(p => p.interfaceId === s.iface);
      }
      if (s.sort === 'traffic') {
        peers = [...peers].sort((a, b) =>
          ((b.totalTx || 0) + (b.totalRx || 0)) - ((a.totalTx || 0) + (a.totalRx || 0)));
      } else if (s.sort === 'seen') {
        peers = [...peers].sort((a, b) => {
          const ta = a.latestHandshakeAt ? new Date(a.latestHandshakeAt).getTime() : 0;
          const tb = b.latestHandshakeAt ? new Date(b.latestHandshakeAt).getTime() : 0;
          return tb - ta;
        });
      } else {
        peers = [...peers].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
      }
      return peers;
    },

    // Human-readable protocol label for dashboard badges

dashProtoLabel(protocol) {
      if (protocol === 'wireguard-1.0' || protocol === 'wireguard') return 'WireGuard';
      if (protocol === 'amneziawg-2.0') return 'AWG2.0';
	  if (protocol === 'amneziawg-3.1') return 'AWG3.1';
      if (protocol === 'amneziawg') return 'AWG';
      return protocol || 'WG';
    },

    // ── End Dashboard ──────────────────────────────────────────────────────────
};
