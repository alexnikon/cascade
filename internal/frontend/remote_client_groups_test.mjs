import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

async function load(file) {
  const code = await readFile(new URL(`./www/js/${file}.js`, import.meta.url));
  return import(`data:text/javascript;base64,${code.toString('base64')}`);
}

const [{ API }, { aliasMethods }, { gatewayMethods }, { peerMethods }] =
  await Promise.all(['api', 'aliases', 'gateways', 'peers'].map(load));

test('peer editor uses the selected server groups even if a previous read arrives late', async t => {
  const api = new API();
  api._apiBase = () => 'https://cascade.test/api';
  const pending = [];
  const writes = [];
  t.after(() => {
    for (const request of pending) request.resolve(Response.json({ groups: [] }));
  });
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (options.method === 'PATCH') {
      writes.push([url, JSON.parse(options.body).groupId]);
      return Response.json({});
    }
    assert.match(url, /\/aliases\/client-groups$/);
    return new Promise(resolve => pending.push({ url, resolve }));
  });
  const app = {
    ...aliasMethods, ...gatewayMethods, ...peerMethods, api,
    activeRemoteId: null, peerRefreshSeq: 0, allPeerRefreshSeq: 0,
    clientGroups: [{ id: 'local-only', name: 'default' }],
    globalSettings: {},
    dashResetServerData() {}, switchPage() {}, loadTunnelInterfaces() {},
    loadSettings() {}, _refreshPeersOrAll() {}, loadAliases() {},
    showToast(message, type) { assert.notEqual(type, 'error', message); },
  };
  const stale = app.loadClientGroups();
  const switched = app.switchToRemote({ id: 'lab', name: 'LAB Cascade' });
  assert.deepEqual(app.clientGroups, []);
  assert.equal(pending[1].url, 'https://cascade.test/api/remotes/lab/proxy/aliases/client-groups');
  pending[1].resolve(Response.json({ groups: [{ id: 'remote-only', name: 'default' }] }));
  await switched;
  pending[0].resolve(Response.json({ groups: [{ id: 'late-local', name: 'default' }] }));
  await stale;

  app.openPeerEdit({ id: 'peer', interfaceId: 'wg10', peerType: 'client' });
  assert.deepEqual(app.clientGroups.map(group => group.id), ['remote-only']);
  assert.equal(app.peerEditForm.groupId, 'remote-only');
  await app.savePeerEdit();
  assert.deepEqual(writes, [
    ['https://cascade.test/api/remotes/lab/proxy/tunnel-interfaces/wg10/peers/peer', 'remote-only'],
  ]);
  pending[2].resolve(Response.json({ groups: [{ id: 'remote-only', name: 'default' }] }));

  app.switchToLocal();
  assert.deepEqual(app.clientGroups, []);
  assert.equal(pending[3].url, 'https://cascade.test/api/aliases/client-groups');
  pending[3].resolve(Response.json({ groups: [{ id: 'local-only', name: 'default' }] }));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(app.clientGroups.map(group => group.id), ['local-only']);
});
