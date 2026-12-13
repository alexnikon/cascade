<script setup>
defineProps({
  remotes: Array,
  remoteTesting: Object,
  remoteTestResult: Object,
  canEditRemotes: Boolean,
});
defineEmits([
  'copy-remote-url', 'test-remote', 'edit-remote', 'delete-remote',
]);
</script>

<template>
<div class="remotes-page flex flex-col gap-4 pb-8">
  <p class="text-sm text-gray-500 dark:text-neutral-400">
    Manage other Cascade instances through this server. Credentials stay on this server.
  </p>

  <!-- Empty state -->
  <div v-if="!remotes.length" class="content-panel bg-white dark:bg-neutral-700 rounded-lg text-center"
    style="border:1px solid var(--light-divider, #e5e7eb); padding:48px 24px;">
    <div style="font-size:2rem; margin-bottom:12px;">🌐</div>
    <p class="text-gray-500 dark:text-neutral-400 text-sm">No remote servers yet.</p>
    <p class="text-gray-400 dark:text-neutral-500 text-xs" style="margin-top:4px;">Add another Cascade instance to manage it from here.</p>
  </div>

  <!-- Remotes table -->
  <div v-else class="content-panel bg-white dark:bg-neutral-700 rounded-lg overflow-hidden" style="border:1px solid var(--light-divider, #e5e7eb);">
    <table class="remote-table w-full text-sm" role="table">
      <thead class="remote-table-heading" role="rowgroup">
        <tr class="bg-gray-50 dark:bg-neutral-600 text-gray-500 dark:text-neutral-400 text-xs uppercase" role="row">
          <th scope="col" class="text-left font-medium tc" role="columnheader">Name</th>
          <th scope="col" class="text-left font-medium tc" role="columnheader">Added</th>
          <th scope="col" class="text-right font-medium tc" role="columnheader">Actions</th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        <tr v-for="remote in remotes" :key="remote.id"
          class="remote-row" role="row">
          <td class="tc wrap-anywhere font-semibold dark:text-neutral-200" role="cell">{{ remote.name }}</td>
          <td class="tc remote-added text-gray-500 dark:text-neutral-400 text-xs" role="cell">{{ remote.createdAt ? new Date(remote.createdAt).toLocaleDateString() : '—' }}</td>
          <td class="tc remote-actions-cell" role="cell">
            <div class="remote-actions">
              <div class="remote-action-group">
                <a :href="remote.url" target="_blank" rel="noopener noreferrer"
                  class="btn text-xs font-medium" aria-label="Open remote in a new tab">Open</a>
                <button type="button" class="remote-test text-xs font-medium" @click="$emit('test-remote', remote)"
                  :disabled="remoteTesting[remote.id]" :data-result="remoteTestResult[remote.id]">
                  <span aria-live="polite">{{ remoteTesting[remote.id] ? 'Testing' : remoteTestResult[remote.id] === 'ok' ? 'OK' : remoteTestResult[remote.id] === 'error' ? 'Error' : 'Test' }}</span>
                </button>
              </div>
              <div class="peer-action-group">
                <button type="button" class="peer-action-button" title="Copy URL" aria-label="Copy URL"
                  @click="$emit('copy-remote-url', remote)">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <rect x="8" y="8" width="12" height="12" rx="2" />
                    <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
                  </svg>
                </button>
                <button v-if="canEditRemotes" type="button" class="peer-action-button" title="Edit server" aria-label="Edit server"
                  @click="$emit('edit-remote', remote)" :disabled="remoteTesting[remote.id]">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                  </svg>
                </button>
                <button type="button" class="peer-action-button icon-delete" title="Remove server" aria-label="Remove server"
                  @click="$emit('delete-remote', remote)">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                </button>
              </div>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</div>
</template>

<style scoped>
.remote-actions,
.remote-action-group {
  align-items: center;
  display: flex;
  gap: 6px;
}

.remote-actions {
  justify-content: flex-end;
  white-space: nowrap;
}

.remote-row { border-top: 1px solid var(--list-separator); }
.remote-added { white-space: nowrap; }
.remote-test { min-inline-size: 5.25em; }

.remote-actions [data-result="ok"] {
  --button-fill: var(--badge-green-bg);
  --button-ink: var(--badge-green-text);
}

.remote-actions [data-result="error"] {
  --button-fill: var(--badge-red-bg);
  --button-ink: var(--badge-red-text);
}

@media (max-width: 1023px) {
  .remotes-page .remote-table {
    display: block;
    min-width: 0;
  }

  .remote-table-heading {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  .remote-table tbody {
    display: block;
  }

  .remote-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: baseline;
    gap: 4px 12px;
    padding: 12px 12px 6px;
  }

  .remote-row:first-child { border-top: 0; }
  .remote-row .tc { padding: 0; }
  .remote-added { text-align: right; }
  .remote-actions-cell { grid-column: 1 / -1; }

  .remote-actions {
    flex-wrap: wrap;
    justify-content: space-between;
    row-gap: 2px;
  }
}
</style>
