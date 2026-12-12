<script setup>
defineOptions({ compatConfig: { MODE: 3 } });
defineProps([
  'cancelRestoreFlow', 'confirmRestoreWithPassword', 'restoreFile', 'restorePreviewLoading',
]);
const restorePassword = defineModel('restorePassword');
</script>

<template>
<div class="modal-overlay" @click.self="cancelRestoreFlow()">
  <div class="modal-panel modal-panel-sm bg-white dark:bg-neutral-700" role="dialog"
    aria-modal="true" aria-labelledby="restore-password-title">
    <div class="modal-header dark:border-neutral-600">
      <p id="restore-password-title" class="text-lg font-semibold dark:text-neutral-100">Encrypted Backup</p>
    </div>
    <div class="modal-body">
      <p class="text-sm text-gray-600 dark:text-neutral-400">
        <strong class="break-all">{{ restoreFile && restoreFile.name }}</strong> is encrypted.
        Enter the password that was used when creating this backup.
      </p>
      <div>
        <label for="restore-backup-password" class="text-sm font-medium dark:text-neutral-300">Password</label>
        <input id="restore-backup-password" v-model="restorePassword" type="password"
          autocomplete="off" placeholder="Backup password"
          class="w-full border border-gray-300 dark:border-neutral-500 dark:bg-neutral-600 dark:text-neutral-100 rounded px-3 py-2 text-sm mt-1"
          @keydown.enter.prevent="confirmRestoreWithPassword()" autofocus>
      </div>
    </div>
    <div class="modal-footer dark:border-neutral-600">
      <button type="button" @click="cancelRestoreFlow()"
        class="bg-gray-200 dark:bg-neutral-600 text-gray-700 dark:text-neutral-200 rounded-lg font-medium text-sm btn modal-action modal-action-cancel">
        Cancel
      </button>
      <button type="button" @click="confirmRestoreWithPassword()"
        :disabled="!restorePassword || restorePreviewLoading"
        class="rounded-lg font-medium text-sm btn text-white"
        style="background:#2563eb;">
        <span v-if="restorePreviewLoading">Analyzing…</span>
        <span v-else>Continue</span>
      </button>
    </div>
  </div>
</div>
</template>
