import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

for (const [entry, file] of [
  ['Vite', './src/pages/remotes/SpeedTestDialog.vue'],
  ['legacy', './templates/views/remotes.html'],
]) {
  test(`speed test history identifies manual records as tunnel tests (${entry})`, async () => {
    const template = await readFile(new URL(file, import.meta.url), 'utf8');
    const expression = template.match(/\{\{\s*(r\.via[^}]+)\}\}/)?.[1];
    assert.ok(expression, 'history route label expression');
    const label = new Function('r', `return (${expression});`);
    assert.equal(label({ via: 'manual' }), '🔒 tunnel (manual)');
    assert.equal(label({ via: 'tunnel' }), '🔒 tunnel');
    assert.equal(label({ via: 'internet' }), '🌐 internet');
  });
}
