import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('speed test history identifies manual records as tunnel tests', async () => {
  const template = await readFile(new URL('./src/pages/remotes/SpeedTestDialog.vue', import.meta.url), 'utf8');
  const expression = template.match(/\{\{\s*(r\.via[^}]+)\}\}/)?.[1];
  assert.ok(expression, 'history route label expression');
  const label = new Function('r', `return (${expression});`);
  assert.equal(label({ via: 'manual' }), '🔒 tunnel (manual)');
  assert.equal(label({ via: 'tunnel' }), '🔒 tunnel');
  assert.equal(label({ via: 'internet' }), '🌐 internet');
});
