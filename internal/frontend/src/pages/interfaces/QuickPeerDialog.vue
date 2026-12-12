<script setup>
defineOptions({ compatConfig: { MODE: 3 } });
defineProps([
  'clientGroups', 'createInlineClientGroup', 'createQuickPeer', 'currentInterface', 'peerMutationInFlight',
  'peerSupportsKeepaliveRange',
]);
const inlineGroupInput = defineModel('inlineGroupInput');
const inlineGroupShowQuick = defineModel('inlineGroupShowQuick');
const peerCreateExpiredDate = defineModel('peerCreateExpiredDate');
const peerCreateGroupId = defineModel('peerCreateGroupId');
const peerCreateKeepaliveTimeout = defineModel('peerCreateKeepaliveTimeout');
const peerCreateName = defineModel('peerCreateName');
const peerCreatePersistentKeepalive = defineModel('peerCreatePersistentKeepalive');
const showQuickPeerCreate = defineModel('showQuickPeerCreate');
</script>

<template>
<div
  class="modal-overlay"
 >
  <div class="bg-white dark:bg-neutral-700 modal-panel modal-panel-xs">
    <div class="modal-header dark:border-neutral-600">
      <h2 class="text-xl font-medium dark:text-neutral-200">New Client</h2>
      <p class="text-sm text-gray-500 dark:text-neutral-400 mt-1">
        IP will be assigned automatically. Keys will be generated on server.
      </p>
    </div>
    <div style="padding:16px 24px 24px;">
      <div class="mb-4">
        <label class="block text-sm font-medium dark:text-neutral-300 mb-1">Name</label>
        <input v-model="peerCreateName" type="text" placeholder="e.g., Phone, Laptop"
          v-on:keyup.enter="createQuickPeer"
          class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
      </div>
      <div class="mb-4">
        <label for="peer-create-persistent-keepalive" class="block text-sm font-medium dark:text-neutral-300 mb-1">Persistent Keepalive (seconds, 0 = off)</label>
        <input id="peer-create-persistent-keepalive" v-model="peerCreatePersistentKeepalive" type="text"
          :inputmode="peerSupportsKeepaliveRange() ? 'text' : 'numeric'"
          :placeholder="peerSupportsKeepaliveRange() ? 'e.g. 25 or 5-25' : 'e.g. 25'"
          @keyup.enter="createQuickPeer"
          class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
        <p class="mt-1 text-xs text-gray-500 dark:text-neutral-400">Leave blank to use the global default.</p>
      </div>
      <div v-if="currentInterface && currentInterface.protocol === 'amneziawg-3.1'" class="mb-4">
        <label for="peer-create-keepalive-timeout" class="block text-sm font-medium dark:text-neutral-300 mb-1">Keepalive Timeout (seconds)</label>
        <input id="peer-create-keepalive-timeout" v-model="peerCreateKeepaliveTimeout" type="text" placeholder="e.g. 5-15"
          @keyup.enter="createQuickPeer"
          class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
        <p class="mt-1 text-xs text-gray-500 dark:text-neutral-400">Leave blank to use the interface value in the client config.</p>
      </div>
      <div class="mb-4">
        <label class="block text-sm font-medium dark:text-neutral-300 mb-1">Expiry date and time <span class="text-gray-400 dark:text-neutral-500 font-normal">(optional)</span></label>
        <div class="flex gap-2">
          <input v-model="peerCreateExpiredDate" type="datetime-local" step="60"
            class="flex-1 px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
          <button v-if="peerCreateExpiredDate" type="button" @click="peerCreateExpiredDate = ''"
            class="px-3 text-xs border rounded dark:border-neutral-600 dark:text-neutral-300">Clear</button>
        </div>
      </div>
      <div class="mb-4">
        <div class="flex items-center justify-between" style="margin-bottom:4px;">
          <label class="block text-sm font-medium dark:text-neutral-300">Client Group</label>
          <button @click="inlineGroupShowQuick = !inlineGroupShowQuick; inlineGroupInput = ''"
            title="Create new group"
            class="flex items-center justify-center w-5 h-5 rounded text-white text-sm font-bold leading-none"
            style="background:#16a34a; flex-shrink:0;">+</button>
        </div>
        <div v-if="inlineGroupShowQuick" class="flex gap-2 mb-2">
          <input v-model="inlineGroupInput"
            type="text"
            placeholder="New group name"
            @keyup.enter="createInlineClientGroup()"
            @keyup.esc="inlineGroupShowQuick = false; inlineGroupInput = ''"
            class="flex-1 px-2 py-1 border rounded text-sm dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
          <button @click="createInlineClientGroup()"
            class="px-2 py-1 rounded text-white text-sm"
            style="background:#16a34a;">Add</button>
        </div>
        <select v-content-select v-model="peerCreateGroupId"
          class="w-full border border-gray-300 dark:border-neutral-500 rounded-lg text-sm dark:bg-neutral-600 dark:text-neutral-100"
          style="padding:8px 12px;">
          <option v-if="clientGroups.length === 0" value="" disabled>Loading groups…</option>
          <option v-for="g in clientGroups" :key="g.id" :value="g.id">{{ g.name }}</option>
        </select>
      </div>
    </div>
    <div class="modal-section dark:border-neutral-600">
      <div class="flex items-center justify-between">
        <div></div>
        <div class="flex gap-3">
          <button @click="showQuickPeerCreate = false"
            class="px-4 py-2 border border-gray-300 dark:border-neutral-500 rounded hover:bg-gray-50 dark:hover:bg-neutral-600 dark:text-neutral-200 transition text-sm modal-action modal-action-cancel">
            Cancel
          </button>
          <button @click="createQuickPeer" :disabled="!peerCreateName || peerMutationInFlight"
            class="px-4 py-2 bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white rounded transition text-sm font-medium">
            Create
          </button>
        </div>
      </div>
    </div>
  </div>
</div>
</template>
