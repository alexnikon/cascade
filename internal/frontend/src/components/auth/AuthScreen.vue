<script setup>
import { onMounted, useTemplateRef, watch } from 'vue';

defineOptions({ compatConfig: { MODE: 3 } });
const props = defineProps({
  authenticated: { type: Boolean, default: null },
  authenticating: Boolean,
  totpRequired: Boolean,
  totpCode: String,
  sessionError: String,
});
const username = defineModel('username', { type: String, required: true });
const password = defineModel('password', { type: String, default: '' });
const emit = defineEmits(['login', 'verify', 'code-input', 'back', 'retry']);
const loginUsername = useTemplateRef('loginUsername');
const loginTOTP = useTemplateRef('loginTOTP');

function focusLoginField() {
  if (props.authenticated !== false) return;
  const input = props.totpRequired ? loginTOTP.value : loginUsername.value;
  input?.focus({ preventScroll: true });
}

onMounted(focusLoginField);
watch(() => [props.authenticated, props.totpRequired], focusLoginField, { flush: 'post' });
</script>

<template>
  <div v-if="authenticated === false" class="auth-screen">
    <!-- Step 1: username + password -->
    <form v-if="!totpRequired" key="password-login" id="login-form" name="login" method="post" @submit.prevent="emit('login')"
      class="shadow-xl bg-white dark:bg-neutral-800 auth-card">
      <div class="auth-brand">
        <img :src="'./img/cascade_favicon.svg'" class="auth-brand-mark" alt="" aria-hidden="true" />
        <div>
          <h1 class="auth-title">Sign in to Cascade</h1>
          <p class="auth-subtitle">Manage your VPN securely</p>
        </div>
      </div>

      <!-- Username field -->
      <div class="auth-field">
        <label for="login-username">Username</label>
        <input id="login-username" ref="loginUsername" type="text" name="username" placeholder="Username" v-model="username"
          autocomplete="username" autocapitalize="none" spellcheck="false" required />
      </div>

      <div class="auth-field">
        <label for="login-password">Password</label>
        <input id="login-password" type="password" name="password" placeholder="Password" v-model="password"
          autocomplete="current-password" required />
      </div>

      <button type="submit" :disabled="authenticating" :aria-busy="String(authenticating)"
        :aria-label="authenticating ? 'Signing in' : 'Sign In'" class="auth-primary">
        <span v-if="!authenticating">Sign In</span>
        <svg class="auth-spinner" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"
          fill="currentColor" v-else>
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
          <path class="opacity-75" fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z">
          </path>
        </svg>
      </button>
    </form>

    <!-- Step 2: TOTP code (shown when totpRequired = true) -->
    <form v-else key="totp-login" id="totp-form" name="totp" @submit.prevent="emit('verify')"
      class="shadow-xl bg-white dark:bg-neutral-800 auth-card">
      <div class="auth-brand">
        <img :src="'./img/cascade_favicon.svg'" class="auth-brand-mark" alt="" aria-hidden="true" />
        <div>
          <h1 class="auth-title">Verification code</h1>
          <p class="auth-subtitle">Use the code saved for this Cascade login</p>
        </div>
      </div>
      <div class="auth-field">
        <label for="totp-code">One-time code</label>
        <input id="totp-code" ref="loginTOTP" name="one-time-code" autocomplete="one-time-code" type="text" inputmode="numeric" maxlength="6" placeholder="000000"
          :value="totpCode" @input="emit('code-input', $event)"
          class="text-center tracking-widest font-mono text-lg" />
      </div>
      <button type="submit" :disabled="authenticating" :aria-busy="String(authenticating)"
        :aria-label="authenticating ? 'Verifying code' : 'Verify'" class="auth-primary">
        <span v-if="!authenticating">Verify</span>
        <svg v-else class="auth-spinner" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
      </button>
      <button type="button" :disabled="authenticating" @click="emit('back')"
        class="w-full py-2 text-sm text-gray-500 dark:text-neutral-400 hover:text-gray-700 transition" style="margin-top:8px;">
        ← Back
      </button>
    </form>
  </div>

  <div v-else-if="sessionError" class="auth-screen">
    <div class="shadow-xl bg-white dark:bg-neutral-800 auth-card">
      <h1 class="auth-title">Unable to load session</h1>
      <p class="auth-subtitle mb-4" role="alert">{{ sessionError }}</p>
      <button type="button" class="auth-primary" @click="emit('retry')">Retry</button>
    </div>
  </div>

  <div v-else class="text-gray-300 dark:text-red-300 pt-24 pb-12" role="status" aria-label="Checking session">
    <svg class="w-5 animate-spin mx-auto" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"
      fill="currentColor" aria-hidden="true">
      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
      <path class="opacity-75" fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z">
      </path>
    </svg>
  </div>
</template>
