<script setup>
defineOptions({ compatConfig: { MODE: 3 } });
defineProps({
  remotes: Array,
  theme: String,
  remoteTesting: Object,
  remoteTestResult: Object,
  canEditRemotes: Boolean,
});
defineEmits([
  'copy-remote-url', 'test-remote', 'edit-remote', 'delete-remote',
]);
</script>

<template>
<div class="remotes-page" style="display:flex; flex-direction:column; gap:24px; padding-bottom:32px;">

  <div class="flex items-center justify-between">
    <div>

      <p class="text-sm text-gray-500 dark:text-neutral-400" style="margin-top:4px;">
        Manage other Cascade instances from this UI. Requests are proxied through this server — credentials never leave the backend.
      </p>
    </div>

  </div>

  <!-- Empty state -->
  <div v-if="!remotes.length" class="content-panel bg-white dark:bg-neutral-700 rounded-lg text-center"
    style="border:1px solid var(--light-divider, #e5e7eb); padding:48px 24px;">
    <div style="font-size:2rem; margin-bottom:12px;">🌐</div>
    <p class="text-gray-500 dark:text-neutral-400 text-sm">No remote servers yet.</p>
    <p class="text-gray-400 dark:text-neutral-500 text-xs" style="margin-top:4px;">Add another Cascade instance to manage it from here.</p>
  </div>

  <!-- Remotes table -->
  <div v-else class="content-panel bg-white dark:bg-neutral-700 rounded-lg overflow-hidden" style="border:1px solid var(--light-divider, #e5e7eb);">
    <table class="w-full text-sm">
      <thead>
        <tr class="bg-gray-50 dark:bg-neutral-600 text-gray-500 dark:text-neutral-400 text-xs uppercase">
          <th class="text-left font-medium tc">Name</th>
          <th class="text-left font-medium tc">Added</th>
          <th class="remote-actions-cell font-medium tc">Actions</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="remote in remotes" :key="remote.id"
          class="border-t dark:border-neutral-600"
          :style="{ 'border-top-color': theme === 'dark' ? '#525252' : '#f3f4f6' }">
          <td class="tc font-medium dark:text-neutral-200">{{ remote.name }}</td>
          <td class="tc text-gray-500 dark:text-neutral-400 text-xs">{{ remote.createdAt ? new Date(remote.createdAt).toLocaleDateString() : '—' }}</td>
          <td class="tc remote-actions-cell">
            <div class="remote-actions">
            <button @click="$emit('copy-remote-url', remote)" class="rounded text-xs font-medium" style="padding:4px 10px;background:var(--badge-neutral-bg);color:var(--badge-neutral-text);">Copy URL</button>
            <a :href="remote.url" target="_blank" rel="noopener noreferrer" class="rounded text-xs font-medium" style="padding:4px 10px;background:var(--badge-neutral-bg);color:var(--badge-neutral-text);">Open remote</a>
            <!-- Test button -->
            <button @click="$emit('test-remote', remote)"
              :disabled="remoteTesting[remote.id]"
              class="rounded text-xs font-medium"
              style="padding:4px 10px;"
              :style="remoteTesting[remote.id] ? 'background:var(--badge-neutral-bg); color:var(--badge-neutral-text); cursor:not-allowed;' :
                      remoteTestResult[remote.id] === 'ok' ? 'background:var(--badge-green-bg); color:var(--badge-green-text);' :
                      remoteTestResult[remote.id] === 'error' ? 'background:var(--badge-red-bg); color:var(--badge-red-text);' :
                      'background:var(--badge-neutral-bg); color:var(--badge-neutral-text);'">
              {{ remoteTesting[remote.id] ? '…' : remoteTestResult[remote.id] === 'ok' ? '✓ OK' : remoteTestResult[remote.id] === 'error' ? '✗ Error' : 'Test' }}
            </button>
            <button v-if="canEditRemotes" @click="$emit('edit-remote', remote)" :disabled="remoteTesting[remote.id]"
              class="rounded text-xs font-medium" style="padding:4px 10px;background:var(--badge-neutral-bg);color:var(--badge-neutral-text);">Edit</button>
            <!-- Delete button -->
            <button @click="$emit('delete-remote', remote)"
              class="button-danger rounded text-xs font-medium"
              style="padding:4px 10px;">
              Remove
            </button>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</div>
</template>
