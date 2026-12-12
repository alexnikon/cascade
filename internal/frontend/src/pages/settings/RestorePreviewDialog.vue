<script setup>
defineOptions({ compatConfig: { MODE: 3 } });
defineProps([
  'cancelRestoreFlow', 'confirmRestoreApply', 'restoreIfaceMap', 'restorePreview', 'showFirstRunSetup',
  'systemRestoring', 'theme',
]);
</script>

<template>
<div class="modal-overlay" @click.self="cancelRestoreFlow()">
  <div class="modal-panel modal-panel-md bg-white dark:bg-neutral-700" role="dialog"
    aria-modal="true" aria-labelledby="restore-preview-title">
    <div class="modal-header dark:border-neutral-600">
      <p id="restore-preview-title" class="text-lg font-semibold dark:text-neutral-100">Restore Backup</p>
    </div>
    <div class="modal-body">
      <div v-if="restorePreview && !restorePreview.needsRemap">
        <p class="text-sm text-gray-600 dark:text-neutral-400" style="margin-bottom:10px;">
          Network interfaces match. Ready to restore.
        </p>
        <div class="restore-ready-box rounded-lg">
          <p class="text-sm">
            ✓ All NAT rules reference interfaces present on this server:
            <strong>{{ (restorePreview.backupIfaces || []).join(', ') || 'none' }}</strong>
          </p>
        </div>
      </div>
      <div v-if="restorePreview && restorePreview.needsRemap">
        <p class="text-sm text-gray-600 dark:text-neutral-400" style="margin-bottom:10px;">
          The backup references network interfaces that differ from this server.
          Map each backup interface to the correct interface on this server.
        </p>
        <div v-for="bi in (restorePreview.backupIfaces || [])" :key="bi"
          class="restore-interface-map-row">
          <span class="text-sm font-mono" :style="{ color: theme === 'dark' ? '#f87171' : '#dc2626' }">{{ bi }}</span>
          <span class="text-sm dark:text-neutral-400">→</span>
          <select v-content-select v-model="restoreIfaceMap[bi]"
            class="dark:bg-neutral-800 dark:text-neutral-200 dark:border-neutral-500">
            <option v-for="si in (restorePreview.serverIfaces || [])" :key="si" :value="si">{{ si }}</option>
          </select>
        </div>
      </div>
      <div class="restore-warning-box rounded-lg">
        <p v-if="showFirstRunSetup" class="text-sm">
          ⚠ This backup will completely replace the state of this new installation and restart Cascade.
          Sign in with an administrator account from the backup after restart.
        </p>
        <p v-else class="text-sm">
          ⚠ This will stop all interfaces, clear firewall rules and ipsets, replace the database,
          and restart the server. A pre-restore backup will be saved automatically.
        </p>
      </div>
    </div>
    <div class="modal-footer dark:border-neutral-600">
      <button type="button" @click="cancelRestoreFlow()"
        class="bg-gray-200 dark:bg-neutral-600 text-gray-700 dark:text-neutral-200 rounded-lg font-medium text-sm btn modal-action modal-action-cancel">
        Cancel
      </button>
      <button type="button" @click="confirmRestoreApply()" :disabled="systemRestoring"
        class="rounded-lg font-medium text-sm btn text-white" style="background:#dc2626;">
        <span v-if="systemRestoring">Restoring…</span>
        <span v-else>⬆ Apply Restore</span>
      </button>
    </div>
  </div>
</div>
</template>
