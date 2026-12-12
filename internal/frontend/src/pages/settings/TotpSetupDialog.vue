<script setup>
defineOptions({ compatConfig: { MODE: 3 } });
defineProps([
  'confirmTOTPEnable', 'totpSetupQrPng', 'totpSetupSaving', 'totpSetupSecret',
]);
const showTOTPSetupModal = defineModel('showTOTPSetupModal');
const totpSetupCode = defineModel('totpSetupCode');
</script>

<template>
<div class="modal-overlay">
  <div class="modal-panel modal-panel-480 bg-white dark:bg-neutral-700">
    <div class="modal-header">
      <h3 class="text-lg font-semibold dark:text-neutral-100">Enable Two-Factor Authentication</h3>
    </div>
    <div class="modal-body">
      <p class="text-sm text-gray-600 dark:text-neutral-300">
        Scan this QR code with your authenticator app (Google Authenticator, Authy, etc.)
      </p>
      <div class="flex justify-center">
        <img v-if="totpSetupQrPng" :src="totpSetupQrPng"
          style="width:200px; height:200px; border-radius:8px; border:1px solid var(--light-divider, #e5e7eb);" />
      </div>
      <div>
        <p class="text-xs text-gray-500 dark:text-neutral-400 mb-1">Manual entry secret:</p>
        <p class="font-mono text-sm dark:text-neutral-200 bg-gray-50 dark:bg-neutral-800 px-3 py-2 rounded"
          style="word-break:break-all;">{{ totpSetupSecret }}</p>
      </div>
      <div>
        <label class="block text-sm font-medium dark:text-neutral-300 mb-1">
          Enter the 6-digit code to confirm
        </label>
        <input v-model="totpSetupCode" type="text" inputmode="numeric" maxlength="6"
          placeholder="000000"
          class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 font-mono text-center text-lg tracking-widest"
          @keyup.enter="confirmTOTPEnable()" />
      </div>
    </div>
    <div class="modal-footer">
      <button @click="showTOTPSetupModal = false"
        class="px-4 py-2 text-sm border dark:border-neutral-500 text-gray-600 dark:text-neutral-300 rounded transition modal-action modal-action-cancel">
        Cancel
      </button>
      <button @click="confirmTOTPEnable()"
        :disabled="totpSetupSaving || !totpSetupCode"
        class="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded text-sm font-medium transition"
        :class="{ 'opacity-50 cursor-not-allowed': totpSetupSaving || !totpSetupCode }">
        Enable 2FA
      </button>
    </div>
  </div>
</div>
</template>
