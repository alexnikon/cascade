<script setup>
defineOptions({ compatConfig: { MODE: 3 } });
defineProps([
  'createApiToken', 'createTokenForm',
]);
const showCreateTokenModal = defineModel('showCreateTokenModal');
</script>

<template>
<div class="modal-overlay">
  <div class="modal-panel modal-panel-sm bg-white dark:bg-neutral-700">
    <div class="modal-header">
      <h3 class="text-lg font-semibold dark:text-neutral-100">Create API Token</h3>
    </div>
    <div class="modal-body">
      <div>
        <label class="block text-sm font-medium dark:text-neutral-300 mb-1">Token name</label>
        <input v-model="createTokenForm.name" type="text" placeholder="e.g. monitoring-script"
          class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 text-sm"
          @keyup.enter="createApiToken()" />
      </div>
      <p class="text-xs text-gray-500 dark:text-neutral-400">
        The token will be shown once after creation. Store it securely — it cannot be retrieved later.
      </p>
    </div>
    <div class="modal-footer">
      <button @click="showCreateTokenModal = false"
        class="px-4 py-2 text-sm border dark:border-neutral-500 text-gray-600 dark:text-neutral-300 rounded transition modal-action modal-action-cancel">
        Cancel
      </button>
      <button @click="createApiToken()"
        class="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded text-sm font-medium transition">
        Create
      </button>
    </div>
  </div>
</div>
</template>
