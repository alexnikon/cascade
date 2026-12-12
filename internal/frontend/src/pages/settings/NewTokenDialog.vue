<script setup>
defineOptions({ compatConfig: { MODE: 3 } });
defineProps([
  'copyTokenToClipboard',
]);
const newTokenValue = defineModel('newTokenValue');
const showNewTokenModal = defineModel('showNewTokenModal');
</script>

<template>
<div class="modal-overlay">
  <div class="modal-panel modal-panel-md api-token-created-modal bg-white dark:bg-neutral-700">
    <div class="modal-header">
      <h3 class="text-lg font-semibold dark:text-neutral-100">Token Created</h3>
    </div>
    <div class="modal-body">
      <div class="api-token-warning bg-amber-50 dark:bg-amber-900 border border-amber-300 dark:border-amber-700 rounded p-3 text-xs text-amber-800 dark:text-amber-200">
        ⚠ This is the only time the token will be shown. Copy it now — it cannot be retrieved later.
      </div>
      <label class="block text-sm font-medium dark:text-neutral-300 mb-1">Your API token</label>
      <div class="api-token-copy-row">
        <code class="api-token-value bg-gray-100 dark:bg-neutral-600 dark:text-neutral-200 select-all">{{ newTokenValue }}</code>
        <button @click="copyTokenToClipboard()"
          class="api-token-copy-button px-3 py-2 text-xs bg-purple-600 hover:bg-purple-700 text-white rounded transition whitespace-nowrap">
          Copy
        </button>
      </div>
      <div class="api-token-usage text-xs text-gray-500 dark:text-neutral-400">
        <span>Usage</span>
        <code class="font-mono bg-gray-100 dark:bg-neutral-600 dark:text-neutral-200 rounded">Authorization: Bearer {{ newTokenValue }}</code>
      </div>
    </div>
    <div class="modal-footer">
      <button @click="showNewTokenModal = false; newTokenValue = ''"
        class="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded text-sm font-medium transition">
        Done
      </button>
    </div>
  </div>
</div>
</template>
