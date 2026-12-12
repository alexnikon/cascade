<script setup>
defineProps([
  'confirmDeletePeer',
]);
const peerDelete = defineModel('peerDelete');
</script>

<template>
  <div class="modal-overlay">
    <div class="modal-panel modal-panel-md" role="dialog" aria-modal="true" aria-labelledby="delete-title">
      <h3 id="delete-title" class="modal-header text-lg font-semibold dark:text-neutral-200">{{ peerDelete && peerDelete.peerType === 'interconnect' ? 'Delete Peer' : 'Delete Client' }}</h3>
      <div class="modal-body">
        <p class="text-sm text-gray-500 dark:text-neutral-300">
          Are you sure you want to delete <strong>{{peerDelete.name}}</strong>? This action cannot be undone.
        </p>
      </div>
      <div class="modal-footer">
        <button type="button" class="modal-action modal-action-cancel" @click="peerDelete = null">Cancel</button>
        <button type="button" class="modal-action button-danger" @click="confirmDeletePeer()">{{ peerDelete && peerDelete.peerType === 'interconnect' ? 'Delete Peer' : 'Delete Client' }}</button>
      </div>
    </div>
  </div>
</template>
