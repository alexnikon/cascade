<script setup>
import { computed, useTemplateRef } from 'vue';

defineOptions({ compatConfig: { MODE: 3 } });
const props = defineProps({
  firstRunSaving: Boolean,
  restorePreviewLoading: Boolean,
  systemRestoring: Boolean,
});
const username = defineModel('username', { type: String, required: true });
const password = defineModel('password', { type: String, required: true });
const passwordConfirm = defineModel('passwordConfirm', { type: String, required: true });
const emit = defineEmits(['create-account', 'select-backup']);
const restoreInput = useTemplateRef('restoreInput');
const busy = computed(() => props.firstRunSaving || props.restorePreviewLoading || props.systemRestoring);

function selectBackup(event) {
  const input = event.target;
  const file = input.files[0];
  if (file) emit('select-backup', file);
  input.value = '';
}
</script>

<template>
  <div class="auth-screen first-run-screen">
    <form id="first-run-form" name="first-run" @submit.prevent="emit('create-account')"
      class="shadow-xl bg-white dark:bg-neutral-800 auth-card" aria-labelledby="setup-title">
      <div class="auth-brand">
        <img :src="'./img/cascade_favicon.svg'" class="auth-brand-mark" alt="" aria-hidden="true" />
        <div>
          <h1 id="setup-title" class="auth-title">Welcome to Cascade</h1>
          <p class="auth-subtitle">Create your administrator account to secure access to this panel.</p>
        </div>
      </div>

      <div class="auth-field">
        <label for="first-run-username">Username</label>
        <input id="first-run-username" v-model="username" type="text" name="username"
          autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="admin"
          :disabled="busy" required />
      </div>

      <div class="auth-field">
        <label for="first-run-password">Password</label>
        <input id="first-run-password" v-model="password" type="password" name="password"
          autocomplete="new-password" placeholder="Minimum 8 characters"
          :disabled="busy" required />
      </div>

      <div class="auth-field">
        <label for="first-run-password-confirm">Confirm Password</label>
        <input id="first-run-password-confirm" v-model="passwordConfirm" type="password"
          name="password-confirm" autocomplete="new-password" placeholder="Repeat password"
          :disabled="busy" required />
      </div>

      <button type="submit" :disabled="busy" class="auth-primary">
        <span v-if="!firstRunSaving">Create Admin Account</span>
        <svg v-else class="w-5 animate-spin mx-auto" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"
          fill="currentColor" aria-label="Creating account">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
          <path class="opacity-75" fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
      </button>

      <div class="auth-divider" aria-hidden="true"><span>or</span></div>
      <input ref="restoreInput" type="file" class="hidden"
        accept=".tar.gz,.gz,.enc"
        :disabled="busy"
        @change="selectBackup" />
      <button type="button" class="auth-secondary"
        :disabled="busy"
        @click="restoreInput.click()">
        <span v-if="restorePreviewLoading">Analyzing backup…</span>
        <span v-else-if="systemRestoring">Restoring…</span>
        <span v-else>Restore from Backup</span>
      </button>

      <p class="auth-subtitle text-center" style="margin-top:10px;">
        Create a new administrator or restore an existing Cascade installation.
      </p>
    </form>
  </div>
</template>
