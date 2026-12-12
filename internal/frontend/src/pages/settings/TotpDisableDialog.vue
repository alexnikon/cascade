<script setup>
defineOptions({ compatConfig: { MODE: 3 } });
defineProps([
  'confirmTOTPDisable',
]);
const showTOTPDisableModal = defineModel('showTOTPDisableModal');
const totpDisableCode = defineModel('totpDisableCode');
</script>

<template>
<div class="modal-overlay">
  <div class="modal-panel modal-panel-sm bg-white dark:bg-neutral-700">
    <div class="modal-header">
      <h3 class="text-lg font-semibold dark:text-neutral-100">Disable Two-Factor Authentication</h3>
    </div>
    <div class="modal-body">
      <p class="text-sm text-gray-600 dark:text-neutral-300">
        Enter your current 6-digit authenticator code to confirm.
      </p>
      <input v-model="totpDisableCode" type="text" inputmode="numeric" maxlength="6"
        placeholder="000000"
        class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 font-mono text-center text-lg tracking-widest"
        @keyup.enter="confirmTOTPDisable()" />
    </div>
    <div class="modal-footer">
      <button @click="showTOTPDisableModal = false"
        class="px-4 py-2 text-sm border dark:border-neutral-500 text-gray-600 dark:text-neutral-300 rounded transition modal-action modal-action-cancel">
        Cancel
      </button>
      <button @click="confirmTOTPDisable()"
        :disabled="!totpDisableCode"
        class="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded text-sm font-medium transition"
        :class="{ 'opacity-50 cursor-not-allowed': !totpDisableCode }">
        Disable 2FA
      </button>
    </div>
  </div>
</div>
</template>
