<script setup>
defineOptions({ compatConfig: { MODE: 3 } });
defineProps({
  remoteEdit: Object,
  remoteEditNeedsConfirmation: Function,
});
defineEmits([
  'close', 'save',
]);
</script>

<template>
<div class="modal-overlay" @click.self="$emit('close')" @keydown.esc="$emit('close')">
  <form class="bg-white dark:bg-neutral-700 rounded-lg modal-panel modal-panel-md"
    role="dialog" aria-modal="true" aria-labelledby="remote-edit-title" @submit.prevent="$emit('save')">
    <div class="modal-header flex items-center justify-between">
      <h2 id="remote-edit-title" class="text-lg font-semibold dark:text-neutral-200">Edit Remote Server</h2>
      <button type="button" @click="$emit('close')" :disabled="remoteEdit.saving" aria-label="Close"
        class="text-gray-400 hover:text-gray-600 dark:hover:text-neutral-200" style="font-size:1.25rem; line-height:1;">✕</button>
    </div>
    <div class="modal-body">
      <div v-if="remoteEdit.error" class="alert-error" role="alert">{{ remoteEdit.error }}</div>
      <div>
        <label for="remote-edit-name" class="block text-sm font-medium dark:text-neutral-300" style="margin-bottom:4px;">Name</label>
        <input id="remote-edit-name" v-model.trim="remoteEdit.name" :disabled="remoteEdit.saving"
          type="text" required placeholder="e.g. Server Berlin"
          class="w-full border rounded text-sm dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200"
          style="padding:8px 10px;" />
      </div>
      <div>
        <label for="remote-edit-url" class="block text-sm font-medium dark:text-neutral-300" style="margin-bottom:4px;">URL</label>
        <input id="remote-edit-url" v-model.trim="remoteEdit.url" @input="remoteEdit.confirmTokenReuse = false"
          :disabled="remoteEdit.saving" type="url" required placeholder="https://cascade.example.com"
          class="w-full border rounded text-sm dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200"
          style="padding:8px 10px;" />
      </div>
      <div>
        <label for="remote-edit-token" class="block text-sm font-medium dark:text-neutral-300" style="margin-bottom:4px;">API Token</label>
        <input id="remote-edit-token" v-model="remoteEdit.token" @input="remoteEdit.confirmTokenReuse = false"
          :disabled="remoteEdit.saving" type="password" placeholder="ws_…" autocomplete="off" aria-describedby="remote-edit-token-help"
          class="w-full border rounded text-sm dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200"
          style="padding:8px 10px;" />
        <p id="remote-edit-token-help" class="text-xs text-gray-500 dark:text-neutral-400" style="margin-top:4px;">Leave blank to keep the current token.</p>
      </div>
      <label v-if="remoteEditNeedsConfirmation(remoteEdit)" class="flex items-start gap-2 text-sm dark:text-neutral-300">
        <input v-model="remoteEdit.confirmTokenReuse" :disabled="remoteEdit.saving" type="checkbox" />
        <span style="overflow-wrap:anywhere;">Send the saved token to {{ remoteEdit.url }}</span>
      </label>
    </div>
    <div class="modal-footer">
      <button type="button" @click="$emit('close')" :disabled="remoteEdit.saving"
        class="rounded-lg text-sm font-medium btn dark:text-neutral-300 modal-action modal-action-cancel"
        style="background:#f3f4f6;">Cancel</button>
      <button type="submit" :disabled="remoteEdit.saving || (remoteEditNeedsConfirmation(remoteEdit) && !remoteEdit.confirmTokenReuse)"
        class="text-white rounded-lg text-sm font-medium btn"
        :style="remoteEdit.saving || (remoteEditNeedsConfirmation(remoteEdit) && !remoteEdit.confirmTokenReuse) ? 'background:#9ca3af; cursor:not-allowed;' : 'background:#2563eb;'">
        {{ remoteEdit.saving ? 'Saving…' : 'Save Changes' }}
      </button>
    </div>
  </form>
</div>

</template>
