import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
const source = await readFile(new URL('www/js/dashboard.js', import.meta.url), 'utf8');
function fixture(overrides = {}) {
  const document = { hidden: false, addEventListener() {} };
  const context = vm.createContext({ document, console, AbortController, setInterval, clearInterval, setTimeout, clearTimeout, ...overrides });
  vm.runInContext(source.replace('export const dashboardMethods', 'globalThis.methods'), context);
  const state = { ...context.methods, authenticated: true, activePage: 'dashboard', dashWidgets: [{ id:'w',type:'monitoring',graphs:['cpu'] }],
    metricsWidgetPeriod: {}, metricsHistory: {}, metricsAreaSeriesCache: {}, metricsChartHeights: {},
    metricsGatewayDist: {}, metricsGatewaySeriesCache: {},
    dashGridRevision: 0, api: {}, metricsKeyLabel: k => k };
  return { state, document };
}
test('five minute history merges server samples and concurrent live samples without duplicates', async () => {
  const {state:s}=fixture(); const now=Math.floor(Date.now()/5000)*5000;
  s.metricsHistory['w:cpu']=[{x:now,y:7}];
  s.api.getMetricsHistory=async()=>({points:[[now-10000,2],[now,8],[now-400000,1]]});
  await s.metricsRefreshHistory();
  assert.equal(s.metricsHistory['w:cpu'].length,2);
  assert.equal(s.metricsHistory['w:cpu'][1].y,8);
});
test('stale responses cannot populate removed widgets or different periods/pages', async () => {
  for (const mutate of [s=>s.activePage='interfaces', s=>s.dashWidgets=[], s=>s.metricsWidgetPeriod.w='1h', s=>s.metricsStopPoller()]) {
    const {state:s}=fixture(); let resolve;
    s.api.getMetricsHistory=()=>new Promise(r=>resolve=r);
    const p=s.metricsRefreshHistory(); mutate(s); resolve({points:[[Date.now(),4]]}); await p;
    assert.equal(s.metricsHistory['w:cpu'],undefined);
  }
});
test('disabled history and API failure preserve live points', async () => {
  const {state:s}=fixture(); const now=Date.now(); s.metricsHistory['w:cpu']=[{x:now,y:4}];
  s.api.getMetricsHistory=async()=>({points:[]}); await s.metricsRefreshHistory();
  assert.equal(s.metricsHistory['w:cpu'][0].y,4);
  s.api.getMetricsHistory=async()=>{throw Error('offline');}; await s.metricsRefreshHistory();
  assert.equal(s.metricsHistory['w:cpu'][0].y,4);
});
test('missing live samples produce a visible gap', () => {
  const {state:s}=fixture(); s.metricsHistory['w:cpu']=[{x:10000,y:1},{x:40000,y:2}];
  s._updateAreaSeriesCache('w','cpu'); assert.equal(s.metricsAreaSeriesCache['w:cpu'][0].data[1].y,null);
});
test('a gateway retains its four empty chart series while new history loads', () => {
  const { state } = fixture();
  state.metricsGatewaySeriesCache = {};
  const metric = 'gateway:test';
  const initial = state.metricsWidgetSeries('w', metric);
  assert.deepEqual(Array.from(initial, series => series.name), ['Admin Down', 'Down', 'Degraded', 'Healthy']);
  assert.ok(initial.every(series => series.data.length === 0));
  state.metricsGatewaySeriesCache['w:' + metric] = [];
  assert.equal(state.metricsWidgetSeries('w', metric), initial);
  state.metricsHistory['w:' + metric] = [{ x: 10_000, y: 1 }, { x: 40_000, y: 3 }];
  state._updateGatewaySeriesCache('w', metric);
  const [, down, , healthy] = state.metricsWidgetSeries('w', metric);
  assert.deepEqual(Array.from(down.data, point => point.y), [100, null, 0]);
  assert.deepEqual(Array.from(healthy.data, point => point.y), [0, null, 100]);
});
test('a pending period edit saves on the original server before switching', async () => {
  const { state } = fixture();
  state.dashWidgets[0].graphs = [];
  state.authenticated = true;
  state.activeRemoteId = 'old';
  const writes = [];
  state.api.putDashboardWidgets = async (widgets, page) => {
    writes.push([state.activeRemoteId, widgets[0].period, page]);
  };
  await state.metricsOnPeriodChange('w', '1h');
  await state.metricsOnPeriodChange('w', '6h');
  assert.deepEqual(writes, []);
  state.dashResetServerData();
  state.activeRemoteId = 'new';
  assert.deepEqual(writes, [['old', '6h', 'dashboard']]);
  assert.equal(state._metricsPeriodSaveTimer, null);
});
test('one history fetch updates all matching widgets and equal data keeps their series', async () => {
  const { state } = fixture();
  state.dashWidgets.push({ id: 'other', type: 'monitoring', graphs: ['cpu'] });
  const payload = { points: [[Date.now(), 27]] };
  let calls = 0;
  state.api.getMetricsHistory = async () => { calls++; return payload; };
  await Promise.all([state.metricsRefreshHistory(), state.metricsRefreshHistory()]);
  assert.equal(calls, 1);
  assert.equal(state.metricsHistory['other:cpu'][0].y, 27);
  const series = state.metricsAreaSeriesCache['w:cpu'];
  await state.metricsRefreshHistory();
  assert.equal(calls, 2);
  assert.equal(state.metricsAreaSeriesCache['w:cpu'], series);
});
test('new server history is independent of pending work from the previous selection', async () => {
  const { state } = fixture();
  state.activeRemoteId = 'old';
  state.dashWidgets[0].graphs.push('mem');
  const widgets = state.dashWidgets;
  const requests = [];
  state.api.getMetricsHistory = ({ key, signal }) => new Promise(resolve => {
    requests.push({ server: state.activeRemoteId, key, signal, resolve });
  });
  const old = state.metricsRefreshHistory();
  state.dashResetServerData();
  assert.deepEqual(requests.map(r => [r.server, r.key, r.signal.aborted]), [
    ['old', 'cpu', true], ['old', 'mem', true],
  ]);
  state.activeRemoteId = 'new';
  state.dashWidgets = widgets;
  const fresh = state.metricsRefreshHistory();
  for (const request of requests.filter(r => r.server === 'new')) request.resolve({ points: [[Date.now(), 44]] });
  await fresh;
  for (const request of requests.filter(r => r.server === 'old')) request.resolve({ points: [[Date.now(), 12]] });
  await old;
  assert.equal(state.metricsHistory['w:cpu'][0].y, 44);
  assert.equal(state.metricsHistory['w:mem'][0].y, 44);
});
test('the latest legend value ignores responses from the previous server', async () => {
  const { state } = fixture();
  state.activeRemoteId = 'old';
  state.metricsWidgetPeriod.w = '1h';
  state.metricsSnapshot = { cpu: 42 };
  let finishOldPoll;
  state.api.getMetrics = () => new Promise(resolve => { finishOldPoll = resolve; });
  const oldPoll = state.metricsTick();
  assert.equal(state.metricsLatestValue('cpu'), 42);

  state.dashResetServerData();
  state.activeRemoteId = 'new';
  state.api.getMetrics = async () => ({ cpu: 0 });
  assert.equal(state.metricsLatestValue('cpu'), null);
  await state.metricsTick();
  finishOldPoll({ cpu: 99 });
  await oldPoll;
  assert.equal(state.metricsLatestValue('cpu'), 0);
  assert.ok(state.metricsSnapshot.frontend.receivedAt > 0);
});
test('switching one widget period leaves other charts and gateway distribution independent', async () => {
  const { state } = fixture();
  const metric = 'gateway:example';
  state.dashWidgets[0].graphs = [metric];
  state.dashWidgets.push({ id: 'same', type: 'monitoring', graphs: [metric] });
  const timestamp = Date.now();
  let completeLive;
  state.api.getMetricsHistory = () => new Promise(resolve => { completeLive = resolve; });
  state.api.getMetricsGatewayDist = async ({ key, period }) => {
    assert.equal(key, metric);
    assert.equal(period, '1h');
    return { buckets: [[timestamp, 1, 0, 0, 1]] };
  };
  state.api.putDashboardWidgets = async () => {};
  const live = state.metricsRefreshHistory();
  try {
    await state.metricsOnPeriodChange('w', '1h');
    completeLive({ points: [[timestamp, 3]] });
    await live;
    assert.equal(state.metricsHistory['w:' + metric], undefined);
    assert.equal(state.metricsWidgetSeries('w', metric)[3].data[0].y, 50);
    assert.equal(state.metricsWidgetSeries('same', metric)[3].data[0].y, 100);
  } finally { state.metricsFlushPeriodSave(); }
});
test('a disabled history setting skips reads and re-enabling it starts catch-up', async () => {
  const { state } = fixture();
  state.metricsSnapshot = { historyEnabled: false };
  let calls = 0;
  state.api.getMetricsHistory = async () => { calls++; return { points: [] }; };
  await state.metricsRefreshHistory();
  assert.equal(calls, 0);
  state.api.getMetrics = async () => ({ cpu: 35, historyEnabled: true });
  await state.metricsTick();
  assert.equal(calls, 1);
});
test('graph settings defer catch-up and request only newly added graphs on save', async () => {
  const { state } = fixture();
  const requests = [];
  state.api.getMetrics = async () => ({ cpu: 10, mem: 20 });
  state.api.getMetricsHistory = async ({ key }) => { requests.push(key); return { points: [] }; };
  state.api.putDashboardWidgets = async () => {};
  state.metricsOpenConfig('w');
  await state.metricsCloseConfig();
  assert.deepEqual(requests, []);
  state.metricsOpenConfig('w');
  await state.metricsRefreshHistory();
  assert.deepEqual(requests, []);
  await state.metricsCloseConfig();
  assert.deepEqual(requests, ['cpu']);
  state.metricsOpenConfig('w');
  state.metricsToggleGraph('mem');
  await state.metricsSaveConfig();
  assert.deepEqual(requests, ['cpu', 'mem']);
});
test('an empty collector snapshot never prunes chart configuration', () => {
  const { state } = fixture();
  state.dashWidgets[0].graphs.push('net:eth0:rx', 'gateway:test');
  state.api.putDashboardWidgets = () => assert.fail('unexpected layout write');
  state.metricsPruneUnavailableGraphs({ interfaces: [], gateways: {} });
  assert.equal(state.dashWidgets[0].graphs.length, 3);
});
test('hidden tabs and unrelated pages do not start polling', () => {
  const {state:s,document:d}=fixture(); d.hidden=true; s.metricsStartPoller(); assert.equal(s.metricsPoller,undefined);
  d.hidden=false; for (const page of ['interfaces','diagnostics']) { s.activePage=page; s._metricsVisibilityHandler(); assert.equal(s.metricsPoller,undefined); }
});
test('one or two graphs fit the body while larger stacks retain a readable minimum', () => {
  const {state:s}=fixture();
  s.metricsChartHeights.w=360;
  assert.equal(s.metricsChartHeight('w'),360);
  s.dashWidgets[0].graphs.push('mem');
  assert.equal(s.metricsChartHeight('w'),176);
  s.metricsChartHeights.w=170;
  assert.equal(s.metricsChartHeight('w'),81);
  s.metricsChartHeights.w=171;
  assert.equal(s.metricsChartHeight('w')*2+8 <= 171,true);
  s.dashWidgets[0].graphs.push('eth0:rx');
  assert.equal(s.metricsChartHeight('w'),90);
  s.metricsChartHeights.w=400;
  assert.equal(s.metricsChartHeight('w'),128);
  s.dashWidgets[0].graphs=['cpu'];
  assert.equal(s.metricsChartHeight('w'),400);
});

test('peers filter and sort save, reload and reset preserve the widget layout', async () => {
  const { state: s } = fixture();
  s.dashWidgets = [{ id: 'peers', type: 'peers', x: 2, fontScale: 1.2 }];
  s.dashPeersState = {};
  s.showToast = () => {};
  let persisted;
  s.api.putDashboardWidgets = async widgets => { persisted = JSON.parse(JSON.stringify(widgets)); };
  const view = s.dashPeersGetState('peers');
  view.iface = 'long-interface-name';
  view.sort = 'seen';
  assert.equal(s.dashPeersViewDirty('peers'), true);
  await s.dashSavePeersView('peers');
  assert.equal(s.dashPeersViewDirty('peers'), false);
  s.dashWidgets = persisted;
  s.dashPeersState = {};
  assert.equal(s.dashPeersGetState('peers').iface, 'long-interface-name');
  assert.equal(s.dashPeersGetState('peers').sort, 'seen');
  await s.dashResetPeersView('peers');
  assert.equal(s.dashPeersGetState('peers').iface, '');
  assert.equal(s.dashPeersGetState('peers').sort, 'name');
  assert.equal(persisted[0].peerFilter, undefined);
  assert.equal(persisted[0].peerSort, undefined);
  assert.equal(persisted[0].x, 2);
  assert.equal(persisted[0].fontScale, 1.2);
});

test('peers header owns the borderless view action and editors are absent', async () => {
  const page = await readFile(new URL('src/pages/DashboardPage.vue', import.meta.url), 'utf8');
  assert.match(page, /<template #actions>[\s\S]*?class="dash-peers-view-action"[\s\S]*?@click\.stop=.*?<\/button>[\s\S]*?<\/template>/);
  assert.match(page, /<PeersWidget v-else-if="w.type === 'peers'"/);
  const peers = await readFile(new URL('src/pages/dashboard/PeersWidget.vue', import.meta.url), 'utf8');
  assert.equal((peers.match(/<select v-content-select /g) || []).length, 2);
  assert.doesNotMatch(peers, /<button/);
  const interfaces = await readFile(new URL('src/pages/InterfacesPage.vue', import.meta.url), 'utf8');
  assert.doesNotMatch(interfaces, /peerEditName|peerEditExpireDate|updatePeerName|updatePeerExpireDate/);
  assert.match(interfaces, /updatePeerAddress/);
  assert.match(interfaces, /expiredDateFormat\(peer\.expiredAt\)/);
  const css = await readFile(new URL('www/css/app.css', import.meta.url), 'utf8');
  assert.match(css, /\.dash-peers-toolbar \{[^}]*display: flex;[^}]*flex-wrap: wrap;[^}]*justify-content: flex-start;/);
  assert.match(css, /\.dash-peers-view-action \{[^}]*border: none;/);
  assert.match(css, /\.dash-peers-view-action:focus-visible/);
});

test('network chart ticks and legend values convert stored megabits to bits per second', async () => {
  const utils = await readFile(new URL('www/js/utils.js', import.meta.url), 'utf8');
  const { formatBitRate } = await import(`data:text/javascript;base64,${Buffer.from(utils).toString('base64')}`);
  const { state } = fixture();
  state.formatBitRate = formatBitRate;
  const network = state.metricsWidgetChartOptions('w', 'net:wg0:rx');
  assert.equal(network.formatValue(0.00357312), '3.57 Kb/s');
  assert.equal(network.formatValue(1250), '1.25 Gb/s');
  assert.equal(network.formatValue(null), '—');
  const cpu = state.metricsWidgetChartOptions('w', 'cpu');
  assert.equal(cpu.formatValue, undefined);
});

test('returning to the tab fetches fresh metrics while the old request is pending', async () => {
  const { state, document } = fixture();
  let releaseOld, releaseNew;
  let calls = 0;
  state.metricsPruneUnavailableGraphs = () => {};
  const signals = [];
  state.api.getMetrics = signal => {
    signals.push(signal);
    return ++calls === 1
      ? new Promise(resolve => { releaseOld = resolve; })
      : new Promise(resolve => { releaseNew = resolve; });
  };
  state.api.getMetricsHistory = async () => ({ points: [] });
  state.metricsStartPoller();
  const oldTick = state.metricsTickPromise;
  try {
    document.hidden = true;
    state._metricsVisibilityHandler();
    assert.equal(signals[0].aborted, true);
    document.hidden = false;
    state._metricsVisibilityHandler();
    const newTick = state.metricsTickPromise;
    assert.equal(calls, 2);
    releaseOld({ cpu: 10 });
    await oldTick;
    assert.equal(state.metricsTickPromise, newTick);
    assert.equal(state.metricsSnapshot, undefined);
    releaseNew({ cpu: 42 });
    await newTick;
    assert.equal(state.metricsSnapshot.cpu, 42);
  } finally { state.metricsStopPoller(); }
});

test('server switching hides the previous dashboard and discards stale loads', async () => {
  const gatewaySource = await readFile(new URL('www/js/gateways.js', import.meta.url), 'utf8');
  const { gatewayMethods } = await import(`data:text/javascript;base64,${Buffer.from(gatewaySource).toString('base64')}`);
  for (const selections of [['B', 'C'], ['B', null, 'B']]) {
    const { state: s } = fixture();
    const layouts = [];
    const systemInfo = [];
    const initialized = [];
    let writes = 0;
    let destroyed = 0;
    Object.assign(s, {
      switchToRemote: gatewayMethods.switchToRemote,
      switchToLocal: gatewayMethods.switchToLocal,
      authenticated: true,
      activeRemoteId: null,
      dashLayoutState: 'ready',
      dashWidgets: [{ id: 'traffic', title: 'A Lab Traffic' }],
      dashGrid: { destroy(removeDOM) { assert.equal(removeDOM, false); destroyed++; } },
      dashSystemInfo: { hostname: 'A' },
      dashShowAddMenu: true,
      metricsConfigWidget: 'traffic',
      metricsWidgetPeriod: { traffic: '6h' },
      loadTunnelInterfaces() {},
      loadSettings() {},
      loadNatRules() {},
      loadDnatRules() {},
      loadAliases() {},
      loadClientGroups() {},
      switchPage() { return this.loadDashboard(); },
      $nextTick(callback) { return Promise.resolve().then(callback); },
      dashRebuildGrid() { initialized.push(this.dashWidgets[0].title); },
      api: {
        setRemote() {},
        clearRemote() {},
        getDashboardWidgets() { return new Promise(resolve => layouts.push(resolve)); },
        getSystemInfo() { return new Promise(resolve => systemInfo.push(resolve)); },
        async putDashboardWidgets() { writes++; },
      },
    });

    const previousInfo = s.loadSystemInfo();
    for (const id of selections) {
      if (id) await s.switchToRemote({ id, name: id });
      else s.switchToLocal();
      assert.equal(s.dashLayoutState, 'loading');
      assert.equal(s.dashWidgets.length, 0);
      assert.equal(s.dashSystemInfo, null);
      assert.equal(s.dashShowAddMenu, false);
      assert.equal(s.metricsConfigWidget, null);
      assert.equal(s.metricsWidgetPeriod.traffic, undefined);
    }
    const title = `${selections.at(-1)} Lab Traffic`;
    const widget = { id: 'traffic', title, type: 'monitoring', period: '1h' };
    const selectedInfo = s.loadSystemInfo();
    layouts.pop()({ widgets: [widget] });
    systemInfo[1]({ hostname: 'selected' });
    await selectedInfo;
    for (const resolve of layouts) resolve({ widgets: [{ ...widget, title: 'Stale' }] });
    systemInfo[0]({ hostname: 'stale' });
    await previousInfo;

    assert.equal(s.dashLayoutState, 'ready');
    assert.deepEqual(initialized, [title]);
    assert.equal(s.dashWidgets[0], widget);
    assert.equal(s.dashSystemInfo.hostname, 'selected');
    assert.equal(s.metricsWidgetPeriod.traffic, '1h');
    assert.equal(destroyed, 1);
    assert.equal(writes, 0);
  }
});

test('a failed dashboard load stays empty until a successful retry', async () => {
  const { state: s } = fixture();
  Object.assign(s, {
    authenticated: true,
    dashWidgets: [],
    dashLayoutState: 'loading',
    natRules: [{}],
    dnatRules: [{}],
    aliases: [{}],
    $nextTick: async () => {},
  });
  s.api.getDashboardWidgets = async () => { throw new Error('Unavailable'); };
  await s.loadDashboard();
  assert.equal(s.dashLayoutState, 'error');
  assert.equal(s.dashWidgets.length, 0);
  s.api.getDashboardWidgets = async () => ({ widgets: [{ id: 'server', type: 'server-info' }] });
  await s.loadDashboard();
  assert.equal(s.dashLayoutState, 'ready');
  assert.equal(s.dashWidgets[0].id, 'server');
});

test('only a change emitted by the active GridStack may save resized geometry', async () => {
  const timers = [];
  const grids = [];
  const element = { style: {}, querySelector() { return null; } };
  function createGrid() {
    const grid = {
      on(event, callback) {
        assert.equal(event, 'change');
        this.change = (target = element) => callback({ target });
      },
      save(saveContent, saveGridOptions, includeDimensions) {
        assert.equal(saveContent, false);
        assert.equal(saveGridOptions, false);
        const item = { id: 'traffic', x: 0, y: 0, minW: 2, minH: 2 };
        includeDimensions({ ...item, w: 2, h: 2 }, item);
        return [item];
      },
      destroy(removeDOM) { assert.equal(removeDOM, false); this.change(); },
    };
    grids.push(grid);
    return grid;
  }
  const { state: s } = fixture({ setTimeout: callback => timers.push(callback) });
  const saved = [];
  Object.assign(s, {
    dashWidgets: [{ id: 'traffic', type: 'monitoring', title: 'A', h: 4 }],
    $nextTick() {},
    dashInitResizeObservers() {},
    api: { async putDashboardWidgets(widgets) { saved.push(widgets); } },
  });
  s.dashInitGrid(element, createGrid);
  s.dashResetServerData();
  s.dashWidgets = [{ id: 'traffic', type: 'monitoring', title: 'B', h: 4 }];
  s.dashInitGrid(element, createGrid);

  timers[0]();
  grids[0].change();
  grids[1].change();
  assert.equal(saved.length, 0);

  timers[1]();
  grids[0].change();
  grids[1].change({ tagName: 'SELECT' });
  assert.equal(saved.length, 0);
  grids[1].change();
  assert.equal(saved.length, 1);
  assert.equal(saved[0][0].w, 2);
  assert.equal(saved[0][0].h, 2);
  assert.equal(saved[0][0].title, 'B');
});

test('compact grid adoption restores saved widget order and size attributes', () => {
  const { state } = fixture({ setTimeout() {} });
  state.isCompactViewport = true;
  state.dashWidgets = [
    { id: 'right', type: 'traffic', x: 6, y: 0, w: 4, h: 3 },
    { id: 'left', type: 'peers', x: 0, y: 0, w: 3, h: 2 },
  ];
  const items = Object.fromEntries(state.dashWidgets.map(({ id }) => [id, {
    id, style: {}, attributes: {},
    querySelector() { return null; },
    setAttribute(name, value) { this.attributes[name] = value; },
  }]));
  const element = {
    style: {}, children: [items.left, items.right],
    querySelector(selector) { return items[selector.split('"')[1]]; },
    insertBefore(item, before) {
      this.children.splice(this.children.indexOf(item), 1);
      this.children.splice(this.children.indexOf(before), 0, item);
    },
  };
  state.dashInitGrid(element, () => ({ on() {} }));
  assert.deepEqual(element.children.map(item => item.id), ['right', 'left']);
  assert.deepEqual(items.right.attributes, {
    'gs-x': 6, 'gs-y': 0, 'gs-w': 4, 'gs-h': 3, 'gs-min-w': 2, 'gs-min-h': 2,
  });
});

test('the compiled dashboard schedules grid adoption after layout load and reset', async () => {
  const { state } = fixture();
  const saved = [{ id: 'old', type: 'traffic', x: 2, y: 6, w: 4, h: 4, fontScale: 1.2 }];
  Object.assign(state, {
    authenticated: true,
    dashGridRevision: 0,
    natRules: [{}], dnatRules: [{}], aliases: [{}],
    api: {
      async getDashboardWidgets() { return { widgets: saved }; },
      async putDashboardWidgets() {},
    },
    dashInitGrid() { assert.fail('the page must mount before grid adoption'); },
  });
  await state.loadDashboard();
  assert.equal(state.dashGridRevision, 1);
  assert.deepEqual(state.dashWidgets, saved);
  state.dashResetLayout();
  assert.equal(state.dashGridRevision, 2);
  assert.deepEqual(state.dashWidgets, state.dashDefaultWidgets());
});

test('adding a widget persists once even during initial grid save suppression', () => {
  const { state } = fixture();
  const writes = [];
  Object.assign(state, {
    dashWidgets: [{ id: 'old', type: 'traffic', x: 0, y: 4, w: 6, h: 5 }],
    $nextTick(callback) { callback(); },
    api: { async putDashboardWidgets(widgets) { writes.push(widgets); } },
  });
  state.dashAddWidget('nat');
  assert.equal(writes.length, 1);
  assert.equal(writes[0][1].y, 9);
  assert.equal(writes[0][1].type, 'nat');
});

test('reset clears widget settings immediately and ignores an earlier layout read', async () => {
  const { state } = fixture();
  const chartId = 'w-output-traffic';
  const key = chartId + ':cpu';
  const previous = [
    { id: chartId, type: 'monitoring', graphs: ['cpu'], period: '1h' },
    { id: 'w-peers', type: 'peers', peerSort: 'seen' },
  ];
  let finishRead;
  let writes = 0;
  Object.assign(state, {
    dashGridRevision: 0,
    dashWidgets: previous,
    dashPeersState: { 'w-peers': { sort: 'seen' } },
    metricsWidgetPeriod: { [chartId]: '1h' },
    metricsChartHeights: { [chartId]: 240 },
    metricsHistory: { [key]: [] },
    api: {
      getDashboardWidgets() { return new Promise(resolve => { finishRead = resolve; }); },
      async putDashboardWidgets() { writes++; },
    },
  });
  const load = state.loadDashboard();
  state.metricsSnapshot = { historyEnabled: false };
  state.metricsOnPeriodChange(chartId, '6h');
  state.metricsHistory[key] = [];
  state._chartOptionsCache = { [key + ':6h']: {} };
  state.dashResetLayout();
  finishRead({ widgets: previous });
  await load;
  assert.equal(writes, 1);
  assert.equal(state._metricsPeriodSaveTimer, null);
  assert.deepEqual(state.dashWidgets, state.dashDefaultWidgets());
  assert.equal(state.metricsWidgetPeriod[chartId], undefined);
  assert.equal(state.metricsChartHeights[chartId], undefined);
  assert.equal(key in state.metricsHistory, false);
  assert.deepEqual(state._chartOptionsCache, {});
  assert.equal(state.dashPeersGetState('w-peers').sort, 'name');
});

test('removing a monitoring widget releases its state and saves once', () => {
  const { state } = fixture();
  const body = {};
  const el = { querySelector: () => body };
  const writes = [];
  let unobserved = false;
  Object.assign(state, {
    metricsHistory: { 'w:cpu': [] },
    metricsWidgetPeriod: { w: '1h' },
    metricsChartHeights: { w: 240 },
    dashGrid: {
      el: { querySelector: () => el },
      removeWidget(element, removeDOM, triggerEvent) {
        assert.equal(element, el);
        assert.equal(removeDOM, false);
        assert.equal(triggerEvent, false);
      },
    },
    _dashResizeObs: {
      unobserve(element) { assert.equal(element, body); unobserved = true; },
    },
    api: { async putDashboardWidgets(widgets) { writes.push([...widgets]); } },
  });
  state.dashRemoveWidget('w');
  assert.equal(unobserved, true);
  assert.deepEqual(writes, [[]]);
  assert.deepEqual(state.metricsHistory, {});
  assert.deepEqual(state.metricsWidgetPeriod, {});
  assert.deepEqual(state.metricsChartHeights, {});
});
