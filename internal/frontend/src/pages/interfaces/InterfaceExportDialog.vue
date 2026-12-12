<script setup>
defineOptions({ compatConfig: { MODE: 3 } });
defineProps([
  'doExportInterface',
]);
const exportInterfaceIncludePeers = defineModel('exportInterfaceIncludePeers');
const showExportInterface = defineModel('showExportInterface');
</script>

<template>
<div class="modal-overlay">
  <div class="bg-white dark:bg-neutral-700 flex flex-col modal-panel modal-panel-md">
    <div class="modal-header">
      <h3 class="text-lg font-semibold dark:text-neutral-100">Export Interface</h3>
    </div>
    <div class="modal-body" style="display:flex;flex-direction:column;gap:16px;">
      <div class="text-sm text-gray-700 dark:text-neutral-300">
        Exports the interface config (including the private key) as a JSON file
        that can be restored via <strong>Import Interface → Cascade Export</strong>.
      </div>
      <label class="flex items-center gap-2 cursor-pointer text-sm text-gray-700 dark:text-neutral-300">
        <input type="checkbox" v-model="exportInterfaceIncludePeers" class="w-4 h-4">
        Include peers (client configs)
      </label>
      <div class="interface-transfer-notice interface-transfer-warning">
        ⚠️ This file contains the server private key. Keep it secure.
      </div>
    </div>
    <div class="modal-footer">
      <button @click="showExportInterface = false"
        class="px-4 py-2 border border-gray-300 dark:border-neutral-500 rounded dark:text-neutral-200 transition modal-action modal-action-cancel">
        Cancel
      </button>
      <button @click="doExportInterface()"
        class="modal-action interface-transfer-download">
        Download
      </button>
    </div>
  </div>
</div>
</template>
