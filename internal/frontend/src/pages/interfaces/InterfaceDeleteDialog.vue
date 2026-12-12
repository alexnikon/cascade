<script setup>
defineProps([
  'confirmDeleteInterface',
]);
const interfaceDelete = defineModel('interfaceDelete');
</script>

<template>
  <div class="modal-overlay">
    <div class="modal-panel modal-panel-md" role="dialog" aria-modal="true" aria-labelledby="delete-title">
      <h3 id="delete-title" class="modal-header text-lg font-semibold dark:text-neutral-200">Delete Interface</h3>
      <div class="modal-body">
        <p class="text-sm text-gray-500 dark:text-neutral-300">
          Are you sure you want to delete interface <strong>{{interfaceDelete.name}} ({{interfaceDelete.id}})</strong>?
        </p>
        <p class="text-sm text-red-600 dark:text-red-400 mt-1">
          This will permanently delete the interface and <strong>all {{ interfaceDelete.disableRoutes ? 'peers' : 'clients' }} ({{ interfaceDelete.peerCount || 0 }})</strong>. This action cannot be undone.
        </p>
      </div>
      <div class="modal-footer">
        <button type="button" class="modal-action modal-action-cancel" @click="interfaceDelete = null">Cancel</button>
        <button type="button" class="modal-action button-danger" @click="confirmDeleteInterface()">Delete Interface</button>
      </div>
    </div>
  </div>
</template>
