<script setup>
import { contentSelectDirective } from '../../../www/js/select-width.js';

defineOptions({ compatConfig: { MODE: 3 } });
defineProps({
  form: { type: Object, required: true },
  gateways: { type: Array, required: true },
  editMode: Boolean,
});
defineEmits(['cancel', 'save', 'add-gateway', 'remove-gateway']);

const vContentSelect = {
  mounted: contentSelectDirective.inserted,
  updated: contentSelectDirective.componentUpdated,
  unmounted: contentSelectDirective.unbind,
};
</script>

<template>
<div class="modal-overlay">
  <div class="bg-white dark:bg-neutral-700 modal-panel modal-panel-md">

    <!-- Header -->
    <div class="modal-header dark:border-neutral-600">
      <h2 class="text-xl font-medium dark:text-neutral-200">{{ editMode ? 'Edit Gateway Group' : 'New Gateway Group' }}</h2>
    </div>

    <!-- Body -->
    <div class="modal-body">

      <div>
        <label class="block text-sm font-medium dark:text-neutral-300 mb-1">Name <span class="text-red-500">*</span></label>
        <input v-model="form.name" type="text" :placeholder="editMode ? undefined : 'e.g. WAN_Failover'"
          class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 text-sm">
      </div>

      <div>
        <label class="block text-sm font-medium dark:text-neutral-300 mb-1">Trigger</label>
        <select v-content-select v-model="form.trigger"
          class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 text-sm">
          <option value="packetloss">Packet Loss</option>
          <option value="latency">Latency</option>
          <option value="packetloss_latency">Packet Loss + Latency</option>
        </select>
      </div>

      <div>
        <label class="block text-sm font-medium dark:text-neutral-300 mb-1">Description</label>
        <input v-model="form.description" type="text" placeholder="Optional"
          class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 text-sm">
      </div>

      <!-- Gateways list -->
      <div>
        <div class="flex items-center justify-between mb-2">
          <p class="text-xs font-semibold uppercase text-gray-400 dark:text-neutral-500 tracking-wide">Gateways</p>
          <button @click="$emit('add-gateway')"
            class="text-xs text-purple-600 dark:text-purple-400">+ Add</button>
        </div>
        <div style="display:flex; flex-direction:column; gap:8px;">
          <div v-for="(entry, idx) in form.gateways" :key="idx"
            class="flex items-center gap-2">
            <select v-content-select v-model="entry.gatewayId"
              class="flex-1 px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
              <option value="">— gateway —</option>
              <option v-for="gw in gateways" :key="gw.id" :value="gw.id">{{gw.name}}</option>
            </select>
            <div>
              <label class="text-xs dark:text-neutral-400">Tier</label>
              <input v-model.number="entry.tier" type="number" min="1" style="width:48px;"
                class="ml-1 px-1 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
            </div>
            <div>
              <label class="text-xs dark:text-neutral-400">Wt</label>
              <input v-model.number="entry.weight" type="number" min="1" style="width:52px;"
                class="ml-1 px-1 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
            </div>
            <button @click="$emit('remove-gateway', idx)"
              class="button-danger p-1">✕</button>
          </div>
        </div>
      </div>
    </div>

    <!-- Footer -->
    <div class="modal-section dark:border-neutral-600">
      <div class="flex gap-3 justify-end">
        <button @click="$emit('cancel')"
          class="px-4 py-2 border border-gray-300 dark:border-neutral-500 rounded dark:text-neutral-200 text-sm transition modal-action modal-action-cancel">
          Cancel
        </button>
        <button @click="$emit('save')"
          class="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded text-sm font-medium transition"
          :class="{ 'modal-action modal-action-save': editMode }">
          {{ editMode ? 'Save Changes' : 'Create Group' }}
        </button>
      </div>
    </div>
  </div>
</div>
</template>
