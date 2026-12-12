import assert from 'node:assert/strict';
import test from 'node:test';
import { retryPageLoad } from './src/page-loading.mjs';

test('the first page load failure schedules a retry', async () => {
  const error = new Error('Failed to fetch dynamically imported module');
  await new Promise((resolve, reject) => retryPageLoad(error, resolve, () => reject(error), 1));
});

test('the second failure stops automatic retries', () => {
  let failed = false;
  retryPageLoad(new Error('Missing page module'), () => assert.fail('Unexpected retry'), () => {
    failed = true;
  }, 2);
  assert.equal(failed, true);
});
