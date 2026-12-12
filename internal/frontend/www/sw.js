/* global caches, clients, fetch, URL */

'use strict';

const scope = new URL(self.registration.scope);
const cachePrefix = 'cascade-pwa:' + encodeURIComponent(scope.pathname) + ':';
const stableCache = cachePrefix + 'static-v1';
const buildCache = cachePrefix + 'build-v1';
const maxBuildAssets = 192;
const hashedAsset = /^build\/assets\/[\w.-]+-[\w-]{8,}\.(?:js|css)$/;
const stablePrefixes = ['css/', 'js/', 'img/', 'docs/'];

async function openCache(name) {
  try {
    return await caches.open(name);
  } catch {
    // Storage can be unavailable in private browsing or under quota pressure.
  }
}

async function readCached(cache, request) {
  try {
    return await cache?.match(request);
  } catch {
    // The network remains usable if Cache Storage fails.
  }
}

async function store(cache, request, response, path, limit) {
  if (!cache || response.status !== 200 || response.redirected
      || /\b(?:no-store|private)\b/i.test(response.headers.get('Cache-Control') || '')) return;

  const type = response.headers.get('Content-Type') || '';
  const html = /^text\/html\b/i.test(type);
  if (html !== (path === 'docs/api-viewer.html')) return;

  try {
    await cache.put(request, response.clone());
    if (limit) {
      // Share recent hashed assets across releases so open tabs can still use them.
      const entries = await cache.keys();
      await Promise.all(entries.slice(0, Math.max(0, entries.length - limit)).map(key => cache.delete(key)));
    }
  } catch {
    // A storage failure must never prevent the fresh response.
  }
}

async function serveBuildAsset(request, path) {
  const cache = await openCache(buildCache);
  const cached = await readCached(cache, request);
  if (cached) return cached;
  const response = await fetch(request);
  await store(cache, request, response, path, maxBuildAssets);
  return response;
}

async function serveStableAsset(request, path) {
  const cache = await openCache(stableCache);
  try {
    const response = await fetch(request, { cache: 'no-cache' });
    await store(cache, request, response, path);
    return response;
  } catch (error) {
    const cached = await readCached(cache, request);
    if (cached) return cached;
    throw error;
  }
}

self.addEventListener('message', event => {
  if (event.data === 'CASCADE_ACTIVATE_UPDATE') event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      const old = keys.filter(key =>
        (key.startsWith(cachePrefix) && key !== stableCache && key !== buildCache)
        || (scope.pathname === '/' && key === 'cascade-static-v3'));
      await Promise.all(old.map(key => caches.delete(key)));
    } finally {
      await clients.claim();
    }
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.mode === 'navigate' || request.cache === 'no-store'
      || request.headers.has('Range')) return;

  const url = new URL(request.url);
  if (url.origin !== scope.origin || url.search || !url.pathname.startsWith(scope.pathname)) return;
  const path = url.pathname.slice(scope.pathname.length);

  if (hashedAsset.test(path)) {
    event.respondWith(serveBuildAsset(request, path));
  } else if (path === 'manifest.json' || stablePrefixes.some(prefix => path.startsWith(prefix))) {
    event.respondWith(serveStableAsset(request, path));
  }
});
