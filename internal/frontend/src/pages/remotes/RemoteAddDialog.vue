<script setup>
defineOptions({ compatConfig: { MODE: 3 } });
defineProps({
  remoteAddNeedsTotp: Boolean,
  remoteAddForm: Object,
  remoteAddError: String,
  remoteAddLoading: Boolean,
});
defineEmits([
  'close', 'add',
]);
</script>

<template>
<div class="modal-overlay" @click.self="$emit('close')">
  <div class="bg-white dark:bg-neutral-700 rounded-lg modal-panel modal-panel-md">
    <div class="modal-header flex items-center justify-between">
      <h2 class="text-lg font-semibold dark:text-neutral-200">Add Remote Server</h2>
      <button @click="$emit('close')" class="text-gray-400 hover:text-gray-600 dark:hover:text-neutral-200" style="font-size:1.25rem; line-height:1;">✕</button>
    </div>
    <div class="modal-body">
      <!-- Step 1: credentials -->
      <template v-if="!remoteAddNeedsTotp">
        <!-- Mode selector -->
        <div style="display:flex; gap:18px; margin-bottom:4px;">
          <label style="display:flex; align-items:center; gap:6px; cursor:pointer;" class="text-sm dark:text-neutral-300">
            <input type="radio" value="login" v-model="remoteAddForm.mode" />
            Log in automatically
          </label>
          <label style="display:flex; align-items:center; gap:6px; cursor:pointer;" class="text-sm dark:text-neutral-300">
            <input type="radio" value="token" v-model="remoteAddForm.mode" />
            Provide API token
          </label>
        </div>
        <p class="text-xs text-gray-500 dark:text-neutral-400" v-if="remoteAddForm.mode === 'login'">
          Cascade will log in to the remote server, create an API token, then log out.
          Your password is <strong>never stored</strong>.
        </p>
        <p class="text-xs text-gray-500 dark:text-neutral-400" v-else>
          Provide an existing API token (<code>ws_…</code>) from the remote server.
          It will be validated and stored as-is.
        </p>
        <div class="alert-error" v-if="remoteAddError">{{ remoteAddError }}</div>
        <div>
          <label class="block text-sm font-medium dark:text-neutral-300" style="margin-bottom:4px;">Name</label>
          <input v-model="remoteAddForm.name" type="text" placeholder="e.g. Server Berlin"
            class="w-full border rounded text-sm dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200"
            style="padding:8px 10px;" />
        </div>
        <div>
          <label class="block text-sm font-medium dark:text-neutral-300" style="margin-bottom:4px;">URL</label>
          <input v-model="remoteAddForm.url" type="url" placeholder="https://cascade.example.com"
            class="w-full border rounded text-sm dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200"
            style="padding:8px 10px;" />
        </div>
        <!-- Login-mode fields -->
        <template v-if="remoteAddForm.mode === 'login'">
          <div>
            <label class="block text-sm font-medium dark:text-neutral-300" style="margin-bottom:4px;">Username</label>
            <input v-model="remoteAddForm.username" type="text" placeholder="admin"
              class="w-full border rounded text-sm dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200"
              style="padding:8px 10px;" />
          </div>
          <div>
            <label class="block text-sm font-medium dark:text-neutral-300" style="margin-bottom:4px;">Password</label>
            <input v-model="remoteAddForm.password" type="password"
              class="w-full border rounded text-sm dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200"
              style="padding:8px 10px;" @keyup.enter="$emit('add')" />
          </div>
        </template>
        <!-- Token-mode field -->
        <template v-else>
          <div>
            <label class="block text-sm font-medium dark:text-neutral-300" style="margin-bottom:4px;">API Token</label>
            <input v-model="remoteAddForm.token" type="password" placeholder="ws_…"
              autocomplete="off"
              class="w-full border rounded text-sm dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200"
              style="padding:8px 10px;" @keyup.enter="$emit('add')" />
          </div>
        </template>
        <!-- TLS option -->
        <label style="display:flex; align-items:center; gap:8px; cursor:pointer; margin-top:4px;">
          <input type="checkbox" v-model="remoteAddForm.skipTlsVerify" />
          <span class="text-sm dark:text-neutral-300">Skip TLS certificate verification</span>
        </label>
        <p v-if="remoteAddForm.skipTlsVerify" class="text-xs" style="color:#f59e0b; margin-top:2px;">
          ⚠ Only use for servers with self-signed certificates on a trusted network.
        </p>
      </template>

      <!-- Step 2: TOTP code -->
      <template v-else>
        <p class="text-xs text-gray-500 dark:text-neutral-400" style="margin-bottom:12px;">
          The remote server has <strong>two-factor authentication</strong> enabled.
          Enter the 6-digit code from your authenticator app.
        </p>
        <div class="alert-error" v-if="remoteAddError">{{ remoteAddError }}</div>
        <div>
          <label class="block text-sm font-medium dark:text-neutral-300" style="margin-bottom:4px;">Authenticator Code</label>
          <input v-model="remoteAddForm.totpCode" type="text" inputmode="numeric"
            pattern="[0-9]{6}" maxlength="6" placeholder="123456" autofocus
            class="w-full border rounded text-sm dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200"
            style="padding:8px 10px; letter-spacing:0.2em; font-size:1.1em;"
            @keyup.enter="$emit('add')" />
        </div>
      </template>
    </div>
    <div class="modal-footer">
      <button @click="$emit('close')"
        class="rounded-lg text-sm font-medium btn dark:text-neutral-300 modal-action modal-action-cancel"
        style="background:#f3f4f6;">Cancel</button>
      <button @click="$emit('add')" :disabled="remoteAddLoading"
        class="text-white rounded-lg text-sm font-medium btn"
        :style="remoteAddLoading ? 'background:#9ca3af; cursor:not-allowed;' : 'background:#2563eb;'">
        {{ remoteAddLoading ? 'Connecting…' : (remoteAddNeedsTotp ? 'Verify & Add' : 'Add Server') }}
      </button>
    </div>
  </div>
</div>
</template>
