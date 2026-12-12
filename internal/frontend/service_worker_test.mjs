import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const source = await readFile(new URL('www/sw.js', import.meta.url), 'utf8');
const origin = 'https://cascade.test';

function fixture(path = '/') {
  const handlers = new Map();
  const stores = new Map();
  const requests = [];
  let claimed = 0;
  let activated = 0;
  const network = { body: 'fresh', type: 'text/javascript', offline: false, headers: {} };
  function addCache(name) {
    if (!stores.has(name)) stores.set(name, new Map());
    return stores.get(name);
  }
  vm.runInNewContext(source, {
    self: {
      registration: { scope: origin + path },
      addEventListener: (name, listener) => handlers.set(name, listener),
      async skipWaiting() { activated++; },
    },
    clients: { async claim() { claimed++; } },
    URL,
    caches: {
      async keys() { return [...stores.keys()]; },
      async delete(name) { return stores.delete(name); },
      async open(name) {
        const store = addCache(name);
        return {
          async match(request) { return store.get(request.url)?.clone(); },
          async put(request, response) { store.set(request.url, response); },
          async keys() { return [...store.keys()].map(url => ({ url })); },
          async delete(request) { return store.delete(request.url); },
        };
      },
    },
    async fetch(request, options) {
      requests.push({ request, options });
      if (network.offline) throw new TypeError('Offline');
      return new Response(network.body, { headers: { 'Content-Type': network.type, ...network.headers } });
    },
  });
  return {
    network, requests, stores, addCache,
    counts: () => ({ claimed, activated }),
    event(type, data) {
      let pending;
      handlers.get(type)?.({ data, waitUntil: value => { pending = value; } });
      return pending;
    },
    fetch(pathname, overrides = {}) {
      let response;
      handlers.get('fetch')({
        request: {
          method: 'GET', mode: 'same-origin', cache: 'default', headers: new Headers(),
          url: new URL(pathname, origin).href, ...overrides,
        },
        respondWith: value => { response = value; },
      });
      return response;
    },
  };
}

for (const scope of ['/', '/admin/']) {
  test('worker separates network-only routes and caches scoped assets at ' + scope, async () => {
    const f = fixture(scope);
    for (const [path, options] of [
      ['api/session', {}],
      ['auth/login', {}],
      ['api/dashboard/widgets', {}],
      ['', { mode: 'navigate' }],
      ['sw.js', {}],
      ['build/manifest.json', {}],
      ['js/pwa.js', { method: 'POST' }],
      ['js/pwa.js', { cache: 'no-store' }],
      ['img/test.svg', { headers: new Headers({ Range: 'bytes=0-15' }) }],
    ]) assert.equal(f.fetch(scope + path, options), undefined, path);
    assert.equal(f.fetch('https://external.test' + scope + 'js/pwa.js'), undefined);
    if (scope !== '/') assert.equal(f.fetch('/js/pwa.js'), undefined);

    const stable = scope + 'js/pwa.js';
    const hashed = scope + 'build/assets/main-Abcdef01.js';
    assert.equal(await (await f.fetch(stable)).text(), 'fresh');
    assert.equal(await (await f.fetch(hashed)).text(), 'fresh');
    f.network.body = 'new';
    assert.equal(await (await f.fetch(stable)).text(), 'new');
    assert.equal(f.requests.at(-1).options.cache, 'no-cache');
    assert.equal(await (await f.fetch(hashed)).text(), 'fresh');
    assert.equal(f.requests.length, 3);
    f.network.offline = true;
    assert.equal(await (await f.fetch(stable)).text(), 'new');
    assert.equal(await (await f.fetch(hashed)).text(), 'fresh');
    await assert.rejects(f.fetch(scope + 'build/assets/missing-Abcdef01.js'), /Offline/);
  });
}

test('worker only stores eligible static responses', async () => {
  const f = fixture();
  f.network.type = 'text/html';
  await f.fetch('/build/assets/main-Abcdef01.js');
  await f.fetch('/css/app.css');
  await f.fetch('/docs/api-viewer.html');
  f.network.type = 'text/javascript';
  f.network.headers['Cache-Control'] = 'no-store';
  await f.fetch('/js/no-store.js');
  f.network.offline = true;
  await assert.rejects(f.fetch('/build/assets/main-Abcdef01.js'), /Offline/);
  await assert.rejects(f.fetch('/css/app.css'), /Offline/);
  await assert.rejects(f.fetch('/js/no-store.js'), /Offline/);
  assert.equal(await (await f.fetch('/docs/api-viewer.html')).text(), 'fresh');
});

test('activation uses explicit messages and leaves other scopes intact', async () => {
  const f = fixture('/admin/');
  const prefix = 'cascade-pwa:%2Fadmin%2F:';
  f.addCache(prefix + 'static-v0');
  f.addCache(prefix + 'build-v1');
  f.addCache('cascade-pwa:%2Fother%2F:static-v0');
  f.addCache('cascade-static-v3');
  assert.equal(f.event('install'), undefined);
  assert.equal(f.event('message', 'unrelated'), undefined);
  assert.deepEqual(f.counts(), { claimed: 0, activated: 0 });
  await f.event('message', 'CASCADE_ACTIVATE_UPDATE');
  await f.event('activate');
  assert.deepEqual(f.counts(), { claimed: 1, activated: 1 });
  assert.deepEqual([...f.stores.keys()], [
    prefix + 'build-v1', 'cascade-pwa:%2Fother%2F:static-v0', 'cascade-static-v3',
  ]);
});

test('new hashed assets evict the oldest entries at the cache limit', async () => {
  const f = fixture();
  const cache = f.addCache('cascade-pwa:%2F:build-v1');
  for (let i = 0; i < 192; i++) {
    cache.set(origin + '/build/assets/chunk-' + String(i).padStart(8, '0') + '.js', new Response());
  }
  const newest = '/build/assets/new-Abcdef01.js';
  await f.fetch(newest);
  assert.equal(cache.size, 192);
  assert.equal(cache.has(origin + '/build/assets/chunk-00000000.js'), false);
  assert.equal(cache.has(origin + newest), true);
});
