<script setup>
defineProps({
  remotes: Array,
  theme: String,
  remoteTesting: Object,
  remoteTestResult: Object,
  canEditRemotes: Boolean,
});
defineEmits([
  'copy-remote-url', 'test-remote', 'edit-remote', 'delete-remote',
]);
</script>

<template>
<div class="remotes-page" style="display:flex; flex-direction:column; gap:24px; padding-bottom:32px;">

  <div class="flex items-center justify-between">
    <div>

      <p class="text-sm text-gray-500 dark:text-neutral-400" style="margin-top:4px;">
        Manage other Cascade instances from this UI. Requests are proxied through this server — credentials never leave the backend.
      </p>
    </div>

  </div>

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
          class="remote-row border-t dark:border-neutral-600" role="row"
          :style="{ 'border-top-color': theme === 'dark' ? '#525252' : '#f3f4f6' }">
          <td class="tc wrap-anywhere font-medium dark:text-neutral-200" role="cell">{{ remote.name }}</td>
          <td class="tc remote-added text-gray-500 dark:text-neutral-400 text-xs" role="cell">{{ remote.createdAt ? new Date(remote.createdAt).toLocaleDateString() : '—' }}</td>
          <td class="tc remote-actions-cell" role="cell">
            <div class="remote-actions">
              <div class="remote-action-group">
                <button type="button" class="text-xs font-medium" @click="$emit('copy-remote-url', remote)">Copy URL</button>
                <a :href="remote.url" target="_blank" rel="noopener noreferrer" class="btn text-xs font-medium">Open remote</a>
              </div>
              <div class="remote-action-group">
                <button type="button" class="text-xs font-medium" @click="$emit('test-remote', remote)"
                  :disabled="remoteTesting[remote.id]" :data-result="remoteTestResult[remote.id]">
                  {{ remoteTesting[remote.id] ? '…' : remoteTestResult[remote.id] === 'ok' ? '✓ OK' : remoteTestResult[remote.id] === 'error' ? '✗ Error' : 'Test' }}
                </button>
                <button v-if="canEditRemotes" type="button" class="text-xs font-medium"
                  @click="$emit('edit-remote', remote)" :disabled="remoteTesting[remote.id]">Edit</button>
                <button type="button" class="button-danger text-xs font-medium" @click="$emit('delete-remote', remote)">Remove</button>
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
  display: flex;
  gap: 6px;
}

.remote-actions {
  justify-content: flex-end;
  white-space: nowrap;
}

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
    gap: 8px 12px;
    padding: 12px;
  }

  .remote-row .tc { padding: 0; }
  .remote-added { text-align: right; }
  .remote-actions-cell { grid-column: 1 / -1; }

  .remote-actions {
    flex-direction: column;
    white-space: normal;
  }

  .remote-action-group {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
  }
}
</style>
