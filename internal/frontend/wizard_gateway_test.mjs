import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';

async function methods(file, name) {
  const source = await readFile(new URL(`www/js/${file}`, import.meta.url), 'utf8');
  return (await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`))[name];
}
const wizard = await methods('wizards.js', 'wizardMethods');
const gateways = await methods('gateways.js', 'gatewayMethods');

function setup(failPath = '') {
  const calls = [];
  const context = {
    ...wizard,
    wizardS2S: { remoteId: 'remote', selectedIfaceIds: ['wg11'], createSrcAlias: false, dstType: 'all', protocol: 'wireguard', localIfaceName: 'local', remoteIfaceName: 'remote', srcAliasName: 'clients', gatewayName: 'gateway', fwRuleName: 'pbr', fallback: 'drop' },
    tunnelInterfaces: [{ id: 'wg11', address: '10.3.0.1/24' }],
    loadTunnelInterfaces: async () => {},
    api: {
      getTunnelInterfaces: async () => ({ interfaces: context.tunnelInterfaces }),
      createTunnelInterface: async body => { calls.push({ path: 'local-interface', body }); return { id: 'wg13' }; },
      startTunnelInterface: async () => {},
      call: async call => { calls.push(call); return call.path === '/diagnostics/ping' ? { reachable: true } : {}; },
      createGateway: async body => { calls.push({ path: 'gateway', body }); return { id: 'gw' }; },
      createAlias: async () => ({ id: 'local-alias' }),
      createFirewallRule: async body => { calls.push({ path: 'pbr', body }); return { id: 'rule' }; },
      applyFirewallRules: async () => { calls.push({ path: 'apply' }); },
      remoteCall: async call => {
        calls.push(call);
        if (call.method === 'post' && call.path === failPath) throw new Error('Injected failure');
        if (call.path === '/system/interfaces') return { interfaces: [{ name: 'eth0' }] };
        if (call.path === '/aliases') return { id: 'remote-alias' };
        if (call.path === '/tunnel-interfaces') return call.method === 'get' ? { interfaces: [] } : { id: 'wg10' };
        return {};
      },
    },
  };
  return { context, calls };
}

test('S2S monitors peer and scopes remote NAT even without local alias', async () => {
  const { context, calls } = setup();
  await context.wizardS2SApply();
  assert.equal(context.wizardS2S.done, true);
  const gateway = calls.find(c => c.path === 'gateway').body;
  assert.equal(gateway.monitorAddress, gateway.gatewayIP);
  assert.equal(calls.find(c => c.path === '/tunnel-interfaces' && c.method === 'post').body.name, 'remote');
  assert.deepEqual(calls.find(c => c.path === '/aliases').body.entries, ['10.3.0.0/24']);
  assert.equal(calls.find(c => c.path === '/nat/rules' && c.method === 'post').body.sourceAliasId, 'remote-alias');
  assert.deepEqual(calls.find(c => c.path === 'pbr').body.source, { type: 'cidr', value: '10.3.0.0/24' });
  assert.ok(calls.findIndex(c => c.path === 'pbr') > calls.findIndex(c => c.path === '/nat/rules' && c.method === 'post'));
  assert.equal(calls.at(-1).path, 'apply');
});
test('S2S uses distinct remote names for two sources with identical wizard names', async () => {
  const remoteInterfaces = [];
  for (const [id, octet] of [['wg10', 2], ['wg11', 6]]) {
    const { context, calls } = setup();
    const w = context.wizardS2S;
    w.remoteIfaceName = w.autoRemoteIfaceName = 'remote-fin-aluy-s2s';
    const remoteCall = context.api.remoteCall;
    context.api.remoteCall = async call => {
      if (call.path !== '/tunnel-interfaces') return remoteCall(call);
      calls.push(call);
      if (call.method === 'get') return { interfaces: remoteInterfaces };
      remoteInterfaces.push({ ...call.body, id });
      return { id };
    };
    await context.wizardS2SApply();
    assert.equal(w.done, true, w.fatalError);
    assert.equal(remoteInterfaces.at(-1).name, 'remote-fin-aluy-s2s-' + octet);
    assert.equal(calls.find(c => c.path === '/aliases' && c.method === 'post').body.name, 'src-s2s-' + id + '-remote');
    assert.equal(calls.find(c => c.path === '/nat/rules' && c.method === 'post').body.name, 'nat-s2s-' + id);
  }
});

for (const path of ['/nat/rules', '/routing/routes']) {
  test(`S2S reports partial configuration when ${path} fails`, async () => {
    const { context, calls } = setup(path);
    await context.wizardS2SApply();
    assert.equal(context.wizardS2S.done, false);
    assert.match(context.wizardS2S.fatalError, /Injected failure/);
    assert.equal(calls.some(c => c.path === 'pbr' || c.path === 'apply'), false);
  });
}

test('S2S without a source alias creates one rule per selected subnet', async () => {
  const { context, calls } = setup();
  context.tunnelInterfaces.push({ id: 'wg12', address: '10.3.4.129/25' }, { id: 'wg14', address: '10.3.5.1/24' });
  context.wizardS2S.selectedIfaceIds.push('wg12');
  await context.wizardS2SApply();
  assert.equal(context.wizardS2S.done, true);
  assert.deepEqual(calls.filter(c => c.path === 'pbr').map(c => c.body.source), [
    { type: 'cidr', value: '10.3.0.0/24' }, { type: 'cidr', value: '10.3.4.128/25' },
  ]);
});

test('S2S refuses to provision with stale client selection or an unbounded IPv4 source', async () => {
  for (const address of ['', '10.3.0.1/0', 'fd00::1/64']) {
    const { context, calls } = setup();
    context.tunnelInterfaces[0].address = address;
    await context.wizardS2SApply();
    assert.match(context.wizardS2S.fatalError, /available client interface/);
    assert.deepEqual(calls, []);
  }
});

test('S2S uses the requested source alias and never substitutes any on failure', async () => {
  for (const id of ['local-alias', '']) {
    const { context, calls } = setup();
    context.wizardS2S.createSrcAlias = true;
    context.api.createAlias = async () => ({ id });
    await context.wizardS2SApply();
    assert.equal(context.wizardS2S.done, Boolean(id));
    const rules = calls.filter(c => c.path === 'pbr');
    assert.deepEqual(rules.map(c => c.body.source), id ? [{ type: 'alias', aliasId: id }] : []);
  }
});

test('S2S skips PBR if the gateway or requested destination alias is missing', async () => {
  for (const missing of ['gateway', 'destination']) {
    const { context, calls } = setup();
    if (missing === 'gateway') {
      context.api.createGateway = async () => ({});
    } else {
      context.wizardS2S.dstType = 'geo';
      context.api.createAlias = async () => ({});
    }
    await context.wizardS2SApply();
    assert.equal(context.wizardS2S.done, false);
    assert.equal(calls.some(c => c.path === 'pbr' || c.path === 'apply'), false);
  }
});
test('admin toggle never sends stale monitor fields', async () => {
  let payload;
  const gw = { id: 'gw', adminDown: false, monitorAddress: '' };
  await gateways.toggleGatewayAdminDown.call({ gateways: [gw], api: { updateGateway: async body => { payload = body; } } }, gw);
  assert.deepEqual(payload, { gatewayId: 'gw', adminDown: true });
});

test('internet monitor creates narrow transit NAT and probes the chosen target through S2S', async () => {
  const { context, calls } = setup();
  Object.assign(context.wizardS2S, { monitorMode: 'internet', monitorIP: '1.1.1.1', remoteEgress: 'eth0' });
  await context.wizardS2SApply();
  assert.equal(context.wizardS2S.done, true);
  assert.equal(calls.find(c => c.path === 'gateway').body.monitorAddress, '1.1.1.1');
  const nat = calls.filter(c => c.path === '/nat/rules' && c.method === 'post');
  assert.equal(nat.length, 2);
  assert.equal(nat[0].body.sourceAliasId, 'remote-alias');
  assert.equal(nat[1].body.source, '10.255.255.1/32');
  assert.equal(nat[1].body.name, 'monitor-s2s-wg10');
  assert.equal(nat[1].body.outInterface, 'eth0');
  assert.deepEqual(calls.find(c => c.path === '/diagnostics/ping').body, { host: '1.1.1.1', interface: 'wg13', count: 3 });
});

test('internet monitor failure never reports completed setup', async () => {
  const { context } = setup();
  Object.assign(context.wizardS2S, { monitorMode: 'internet', monitorIP: '1.1.1.1', remoteEgress: 'eth0' });
  context.api.call = async () => ({ reachable: false });
  await context.wizardS2SApply();
  assert.equal(context.wizardS2S.done, false);
  assert.match(context.wizardS2S.fatalError, /Monitor IP did not reply/);
});

test('transit NAT failure prevents probing and success', async () => {
  const { context, calls } = setup();
  Object.assign(context.wizardS2S, { monitorMode: 'internet', monitorIP: '1.1.1.1', remoteEgress: 'eth0' });
  const original = context.api.remoteCall;
  context.api.remoteCall = async call => {
    if (call.path === '/nat/rules' && call.body?.source) throw new Error('Transit NAT failed');
    return original(call);
  };
  await context.wizardS2SApply();
  assert.equal(context.wizardS2S.done, false);
  assert.match(context.wizardS2S.fatalError, /Transit NAT failed/);
  assert.equal(calls.some(c => c.path === '/diagnostics/ping'), false);
});

test('gateway forms explain custom tunnel targets without blocking uplinks', async () => {
  const dialog = await readFile(new URL('src/pages/gateways/GatewayDialog.vue', import.meta.url), 'utf8');
  const condition = dialog.match(new RegExp(`v-if="(form\\.monitorAddress[^"\\n]+)" class="text-xs text-amber`))[1];
  const visible = new Function('form', `return Boolean(${condition})`);
  assert.equal(visible({ interface: 'wg13', gatewayIP: '10.255.255.6', monitorAddress: '1.1.1.1' }), true);
  assert.equal(visible({ interface: 'wg13', gatewayIP: '10.255.255.6', monitorAddress: '10.255.255.6' }), false);
  assert.equal(visible({ interface: 'ens1', gatewayIP: '192.0.2.1', monitorAddress: '1.1.1.1' }), false);
});

test('gateway startup is neutral while real results and administrative state remain visible', () => {
  const gateway = { enabled: true, monitor: true, adminDown: false };
  assert.equal(gateways.gatewayStatusLabel('unknown', gateway), 'Waiting…');
  assert.equal(gateways.gatewayStatusLabel(undefined, gateway), 'Waiting…');
  assert.equal(gateways.gatewayStatusColor('unknown'), '#9ca3af');
  for (const [status, label] of [['healthy', 'Healthy'], ['degraded', 'Degraded'], ['down', 'Down']]) {
    assert.equal(gateways.gatewayStatusLabel(status, gateway), label);
  }
  assert.equal(gateways.gatewayStatusLabel('unknown', { ...gateway, monitor: false }), 'Unknown');
  assert.equal(gateways.gatewayStatusLabel('unknown', { ...gateway, enabled: false }), 'Unknown');
  assert.equal(gateways.gatewayStatusLabel('unknown', { ...gateway, adminDown: true }), 'Admin Down');
  assert.equal(gateways.gatewayStatusLabel('admin_down'), 'Admin Down');
  assert.equal(gateways.gatewayStatusLabel('unknown'), 'Unknown');
});

test('editing inherited gateway window keeps the field empty and saves inheritance', async () => {
  const context = {
    ...gateways, showToast() {},
    api: { updateGateway: async body => { assert.equal(body.windowSeconds, null); }, getGateways: async () => ({ gateways: [] }) },
  };
  context.openGatewayEdit({ id: 'test', name: 'test', interface: 'eth0', gatewayIP: '192.0.2.1', monitorAddress: '', windowSeconds: 0 });
  assert.equal(context.gatewayEdit.windowSeconds, null);
  await context.saveGatewayEdit();
  context.openGatewayEdit({ id: 'test', windowSeconds: 45 });
  assert.equal(context.gatewayEdit.windowSeconds, 45);
});

function repairSetup({ routeGateway = '10.255.255.1', missing = '', pending = false, switchedGateway = false, change = '' } = {}) {
  const { context, calls } = setup();
  const source = '10.3.0.0/24';
  const local = { id: 'wg13', name: 'local', publicKey: 'local-key', address: '10.255.255.1/30',
    disableRoutes: true, protocol: 'wireguard', enabled: true, mss: 0 };
  const target = { ...local, id: 'wg10', name: 'remote', publicKey: 'remote-key', address: '10.255.255.2/30' };
  const peer = iface => ({ peerType: 'interconnect', publicKey: iface.publicKey, address: iface.address, enabled: true });
  context.tunnelInterfaces.push(local);
  const localAPI = {
    '/tunnel-interfaces/wg13/peers': { peers: missing === 'peer' ? [] : [peer(target)] },
    '/aliases': [],
    '/gateways': { gateways: [{ id: 'gw', name: 'gateway', interface: 'wg13', gatewayIP: '10.255.255.2',
      monitorAddress: '10.255.255.2', monitor: true, enabled: true, monitorInterval: 5, monitorRule: 'icmp_only', latencyThreshold: 500 }] },
    '/firewall/pending': { hasPendingChanges: pending },
    '/firewall/rules': missing === 'pbr' ? [] : [{
      id: 'rule', name: 'pbr', enabled: true, interface: 'any', protocol: 'any',
      source: { type: 'cidr', value: source }, destination: { type: 'any' },
      action: 'accept', gatewayId: switchedGateway ? 'another-gateway' : 'gw', fallbackToDefault: false,
    }],
  };
  const remoteAPI = {
    '/tunnel-interfaces': { interfaces: [target] },
    '/tunnel-interfaces/wg10/peers': { peers: [peer(local)] },
    '/tunnel-interfaces/wg10/export-params': { publicKey: target.publicKey, presharedKey: 'existing-test-psk' },
    '/routing/routes': { routes: missing === 'route' ? [] : [{ destination: source, enabled: true, dev: 'wg10', gateway: routeGateway }] },
    '/aliases': [{ id: 'source', type: 'network', name: 'clients-remote', entries: [source] }],
    '/nat/rules': { rules: missing === 'nat' ? [] : [{ name: 'nat-remote', type: 'MASQUERADE', outInterface: 'eth0', enabled: true, sourceAliasId: 'source' }] },
    '/system/interfaces': { interfaces: [{ name: 'eth0' }] },
  };
  if (change === 'mss') local.mss = 1320;
  if (change === 'monitor') localAPI['/gateways'].gateways[0].monitorInterval = 17;
  if (change === 'nat') remoteAPI['/nat/rules'].rules[0].outInterface = 'eth1';
  if (change === 'peer') localAPI['/tunnel-interfaces/wg13/peers'].peers[0].enabled = false;
  if (change === 'awg') {
    context.wizardS2S.protocol = local.protocol = target.protocol = 'amneziawg-3.1';
    local.settings = { headerProtectionKey: 'first-test-key' };
    target.settings = { headerProtectionKey: 'second-test-key' };
  }
  context.api.call = async request => {
    calls.push(request);
    return localAPI[request.path];
  };
  context.api.remoteCall = async request => {
    calls.push(request);
    return remoteAPI[request.path];
  };
  return { context, calls };
}

const repairWrites = calls => calls.filter(call => call.method === 'post' || ['local-interface', 'gateway', 'pbr', 'apply'].includes(call.path));

test('S2S rerun offers Repair and reuses an existing pair without writes', async () => {
  const { context, calls } = repairSetup();
  await context.wizardS2SApply();
  assert.equal(context.wizardS2S.repairKey, 'wg13:wg10');
  assert.deepEqual(repairWrites(calls), []);
  await context.wizardS2SApply(context.wizardS2S.repairKey);
  assert.equal(context.wizardS2S.done, true, context.wizardS2S.fatalError);
  assert.ok(context.wizardS2S.steps.some(step => step.detail === 'Reused: 10.3.0.0/24'));
  assert.deepEqual(repairWrites(calls), []);
});

for (const [missing, path] of [
  ['route', '/routing/routes'], ['nat', '/nat/rules'], ['peer', '/tunnel-interfaces/wg13/peers/import-json'],
]) {
  test(`S2S Repair restores only the missing ${missing}`, async () => {
    const { context, calls } = repairSetup({ missing });
    await context.wizardS2SApply('wg13:wg10');
    assert.equal(context.wizardS2S.done, true, context.wizardS2S.fatalError);
    assert.deepEqual(repairWrites(calls).map(call => call.path), [path]);
  });
}

test('S2S Repair creates a separate alias when the legacy name belongs to another tunnel', async () => {
  const { context, calls } = repairSetup({ missing: 'nat' });
  const remoteCall = context.api.remoteCall;
  const aliases = [{ id: 'other', type: 'network', name: 'clients-remote', entries: ['10.20.0.0/24'] }];
  const rules = [{ name: 'nat-remote', type: 'MASQUERADE', outInterface: 'eth0', enabled: true, sourceAliasId: 'other' }];
  context.api.remoteCall = async call => {
    if (call.path !== '/aliases' && call.path !== '/nat/rules') return remoteCall(call);
    calls.push(call);
    if (call.method === 'get') return call.path === '/aliases' ? aliases : { rules };
    if (call.path === '/aliases') {
      const alias = { ...call.body, id: 'new-alias' };
      aliases.push(alias);
      return alias;
    }
    rules.push({ ...call.body, enabled: true });
    return {};
  };
  await context.wizardS2SApply('wg13:wg10');
  assert.equal(context.wizardS2S.done, true, context.wizardS2S.fatalError);
  assert.deepEqual(repairWrites(calls).map(call => call.body.name), ['src-s2s-wg10-remote', 'nat-s2s-wg10']);
  calls.length = 0;
  await context.wizardS2SApply('wg13:wg10');
  assert.equal(context.wizardS2S.done, true, context.wizardS2S.fatalError);
  assert.deepEqual(repairWrites(calls), []);
});

test('S2S Repair preserves a route to a different tunnel and a manually switched gateway', async () => {
  for (const options of [{ routeGateway: '10.255.255.5' }, { switchedGateway: true }]) {
    const { context, calls } = repairSetup(options);
    await context.wizardS2SApply('wg13:wg10');
    assert.match(context.wizardS2S.fatalError, /Kept unchanged/);
    assert.deepEqual(repairWrites(calls), []);
  }
});

test('S2S Repair drafts missing PBR without applying unrelated pending firewall edits', async () => {
  const { context, calls } = repairSetup({ missing: 'pbr', pending: true });
  await context.wizardS2SApply('wg13:wg10');
  assert.match(context.wizardS2S.fatalError, /Review and apply/);
  assert.deepEqual(repairWrites(calls).map(call => call.path), ['pbr']);
});


for (const [change, expected] of [
  ['mss', /Current MSS: 1320/], ['monitor', /Creating gateway/],
  ['nat', /Adding NAT on remote/], ['peer', /peer is disabled/], ['awg', /AmneziaWG settings differ/],
]) {
  test(`S2S Repair reports a changed ${change} and preserves the existing configuration`, async () => {
    const { context, calls } = repairSetup({ change });
    await context.wizardS2SApply();
    assert.equal(context.wizardS2S.repairKey, 'wg13:wg10');
    await context.wizardS2SApply(context.wizardS2S.repairKey);
    assert.match(context.wizardS2S.fatalError, expected);
    assert.doesNotMatch(context.wizardS2S.fatalError, /first-test-key|second-test-key/);
    assert.deepEqual(repairWrites(calls), []);
  });
}

test('S2S configures HTTP after remote transit NAT and verifies the expected response', async () => {
  const { context, calls } = setup();
  Object.assign(context.wizardS2S, {
    httpMonitor: true, httpMonitorURL: 'https://example.com/health',
    httpExpectedStatus: 204, httpMonitorRule: 'all', remoteEgress: 'eth0',
  });
  const base = context.api.call;
  context.api.call = async call => {
    await base(call);
    return { statusCode: 204, expectedStatus: 204, latencyMs: 123 };
  };
  await context.wizardS2SApply();
  assert.equal(context.wizardS2S.done, true, context.wizardS2S.fatalError);
  const gateway = calls.find(c => c.path === 'gateway').body;
  assert.equal(gateway.monitorAddress, gateway.gatewayIP);
  assert.equal(gateway.monitorRule, 'all');
  assert.deepEqual(gateway.monitorHttp, { enabled: true, url: 'https://example.com/health', expectedStatus: 204 });
  const nat = calls.findIndex(c => c.path === '/nat/rules' && c.body?.source === '10.255.255.1/32');
  const probe = calls.findIndex(c => c.path === '/gateways/gw/http-probe');
  assert.ok(nat >= 0 && nat < calls.findIndex(c => c.path === 'gateway'));
  assert.ok(probe > nat && probe < calls.findIndex(c => c.path === 'apply'));
});

test('S2S shares transit NAT for ICMP and HTTP and reports an unexpected HTTP status', async () => {
  const { context, calls } = setup();
  Object.assign(context.wizardS2S, {
    monitorMode: 'internet', monitorIP: '1.1.1.1', remoteEgress: 'eth0',
    httpMonitor: true, httpMonitorURL: 'https://example.com/', httpExpectedStatus: 200, httpMonitorRule: 'any',
  });
  const call = context.api.call;
  context.api.call = async request => {
    const result = await call(request);
    return request.path === '/gateways/gw/http-probe' ? { statusCode: 503, expectedStatus: 200 } : result;
  };
  await context.wizardS2SApply();
  assert.equal(calls.filter(c => c.path === '/nat/rules' && c.body?.source === '10.255.255.1/32').length, 1);
  assert.match(context.wizardS2S.fatalError, /HTTP 503, expected 200/);
  assert.ok(calls.every(c => c.path !== 'apply'));
});

test('S2S Repair preserves existing HTTP settings and creates the missing transit NAT only once', async () => {
  const { context, calls } = repairSetup();
  const local = context.api.call;
  context.api.call = async request => {
    const result = await local(request);
    if (request.path === '/gateways') Object.assign(result.gateways[0], {
      monitorRule: 'any', monitorInterval: 17,
      monitorHttp: { url: 'https://example.com/custom', expectedStatus: 202 },
    });
    return request.path === '/gateways/gw/http-probe' ? { statusCode: 202, expectedStatus: 202, latencyMs: 90 } : result;
  };
  const remote = context.api.remoteCall;
  const created = [];
  context.api.remoteCall = async request => {
    const result = await remote(request);
    if (request.path !== '/nat/rules') return result;
    if (request.method === 'get') return { rules: [...result.rules, ...created] };
    created.push({ ...request.body, enabled: true });
    return created.at(-1);
  };
  for (let i = 0; i < 2; i++) {
    calls.length = 0;
    await context.wizardS2SApply('wg13:wg10');
    assert.equal(context.wizardS2S.done, true, context.wizardS2S.fatalError);
    assert.deepEqual(repairWrites(calls).map(call => call.path), i ? ['/gateways/gw/http-probe'] : ['/nat/rules', '/gateways/gw/http-probe']);
  }
  assert.equal(created[0].source, '10.255.255.1/32');
});
