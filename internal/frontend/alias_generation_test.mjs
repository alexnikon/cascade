import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const source = await readFile(new URL('./www/js/aliases.js', import.meta.url));
const { aliasMethods } = await import(`data:text/javascript;base64,${source.toString('base64')}`);

async function fixture({ rejectGeneration = false } = {}) {
  const calls = [];
  const app = {
    ...aliasMethods,
    countries: [],
    loadAliases: async () => {},
    showToast: (message, type) => calls.push(['toast', message, type]),
    _pollAliasJob: (id, job) => calls.push(['poll', id, job]),
    api: {
      updateAlias: async data => calls.push(['update', data]),
      generateAlias: async data => {
        calls.push(['generate', data]);
        if (rejectGeneration) throw new Error('Generation is already running');
        return { jobId: 'job' };
      },
    },
  };
  await app.openAliasEdit({
    id: 'alias', name: 'Networks', type: 'ipset',
    generatorOpts: { asnList: '64500, 64501' },
    autoRefresh: { enabled: true, days: 7 },
  });
  return { app, calls };
}

test('saving an edited ASN list starts generation with the full list and refresh settings', async () => {
  const { app, calls } = await fixture();
  app.aliasEdit.genAsnList += ', AS64502';
  app.aliasEdit.autoRefreshDays = 3;
  await app.saveAliasEdit();
  assert.deepEqual(calls[0], ['update', { id: 'alias', name: 'Networks', description: '' }]);
  assert.deepEqual(calls[1], ['generate', {
    id: 'alias', asnList: '64500, 64501, AS64502', autoRefresh: { enabled: true, days: 3 },
  }]);
  assert.deepEqual(calls.at(-1), ['poll', 'alias', 'job']);
  assert.equal(app.showAliasEdit, false);
});

test('saving metadata keeps the refresh schedule and does not regenerate an unchanged ASN list', async () => {
  const { app, calls } = await fixture();
  app.aliasEdit.description = 'New description';
  await app.saveAliasEdit();
  assert.deepEqual(calls[0][1].autoRefresh, { enabled: true, days: 7 });
  assert.equal(calls.some(([kind]) => kind === 'generate'), false);
});

test('a rejected regeneration leaves the edited list open for retry', async () => {
  const { app, calls } = await fixture({ rejectGeneration: true });
  app.aliasEdit.genAsnList += ', 64502';
  await app.saveAliasEdit();
  assert.equal(app.showAliasEdit, true);
  assert.equal(app.aliasEdit.genAsnList, '64500, 64501, 64502');
  assert.deepEqual(calls.at(-1), ['toast', 'Generation is already running', 'error']);
});

test('late IPSet entries stay with the editor that requested them', async () => {
  let resolveEntries;
  const app = {
    ...aliasMethods,
    countries: [],
    api: {
      getAliasEntries: () => new Promise(resolve => { resolveEntries = resolve; }),
    },
  };
  const opening = app.openAliasEdit({ id: 'set', name: 'Set', type: 'ipset', entryCount: 1 });
  assert.equal(app.aliasEdit.ipsetEntriesLoading, true);

  await app.openAliasEdit({ id: 'host', name: 'Host', type: 'host', entries: ['192.0.2.1'] });
  resolveEntries({ entries: ['198.51.100.0/24'] });
  await opening;

  assert.equal(app.aliasEdit.id, 'host');
  assert.equal(app.aliasEdit.entries, '192.0.2.1');
  assert.equal(app.aliasEdit.ipsetEntries, '');
  assert.equal(app.aliasEdit.ipsetEntriesLoaded, false);
});
