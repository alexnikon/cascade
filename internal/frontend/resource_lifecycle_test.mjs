import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import test from 'node:test';
import { formatRelativeTime } from './www/js/utils.js';

const source = await readFile(new URL('www/js/aliases.js', import.meta.url), 'utf8');
function fixture() {
  const timers = new Map(); let id = 0;
  const sandbox = { console, setTimeout(fn) { timers.set(++id, fn); return id; }, clearTimeout(id) { timers.delete(id); } };
  vm.createContext(sandbox);
  vm.runInContext(source.replace(/import[^;]+;/g, '').replace('export const aliasMethods', 'globalThis.methods'), sandbox);
  const state = { ...sandbox.methods, api: {}, loadAliases: async () => {}, showToast() {} };
  return { state, timers, async tick() { const [key, fn] = timers.entries().next().value; timers.delete(key); await fn(); } };
}

test('alias polling waits for the previous response and stops for unknown jobs', async () => {
  const f = fixture(); let resolve;
  f.state.api.getAliasJobStatus = () => new Promise(r => { resolve = r; });
  f.state._pollAliasJob('alias', 'job');
  const pending = f.tick();
  assert.equal(f.timers.size, 0);
  resolve({ status: 'running' }); await pending;
  assert.equal(f.timers.size, 1);
  f.state.api.getAliasJobStatus = async () => ({ status: 'unknown' });
  await f.tick(); assert.equal(f.timers.size, 0); assert.equal(f.state.aliasGeneratingId, null);
});

test('cancelled alias polling ignores its in-flight response', async () => {
  const f = fixture(); let resolve;
  f.state.api.getAliasJobStatus = () => new Promise(r => { resolve = r; });
  f.state._pollAliasJob('alias', 'job'); const pending = f.tick();
  f.state._stopAliasJobPoll(); resolve({ status: 'running' }); await pending;
  assert.equal(f.timers.size, 0); assert.equal(f.state.aliasGeneratingId, null);
});

test('the standalone API guide can render Markdown with the browser bundle', async () => {
  const sandbox = vm.createContext({});
  const markedSource = await readFile(new URL('www/js/vendor/marked.min.js', import.meta.url), 'utf8');
  vm.runInContext(markedSource, sandbox);
  assert.match(sandbox.marked.parse('# Heading'), /<h1>Heading<\/h1>/);
  assert.match(sandbox.marked.parse('| Key | Value |\n| --- | --- |\n| a | b |'), /<table>/);
});

test('relative handshake time preserves English wording and rounds down at unit boundaries', () => {
  const now = Date.UTC(2026, 0, 1);
  const at = seconds => formatRelativeTime(new Date(now + seconds * 1000), now);
  const day = 86400;
  assert.equal(at(0), 'just now');
  assert.equal(at(-9.999), 'just now');
  assert.equal(at(9.999), 'right now');
  assert.equal(at(-10), '10 seconds ago');
  assert.equal(at(-59.999), '59 seconds ago');
  assert.equal(at(-60), '1 minute ago');
  assert.equal(at(119.999), 'in 1 minute');
  assert.equal(at(-3600), '1 hour ago');
  assert.equal(at(-day), '1 day ago');
  assert.equal(at(-7 * day), '1 week ago');
  assert.equal(at(-30 * day), '4 weeks ago');
  assert.equal(at(-31 * day), '1 month ago');
  assert.equal(at(-365 * day), '1 year ago');
  assert.equal(formatRelativeTime(new Date(NaN), now), '—');
});
