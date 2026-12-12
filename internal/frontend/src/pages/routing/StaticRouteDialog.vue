<script setup>
import { computed } from 'vue';
import { contentSelectDirective } from '../../../www/js/select-width.js';

defineOptions({ compatConfig: { MODE: 3 } });
const props = defineProps({
  form: { type: Object, required: true },
  editMode: Boolean,
  interfaces: { type: Array, required: true },
  routingTables: { type: Array, required: true },
  gateways: { type: Array, required: true },
  gatewayGroups: { type: Array, required: true },
});
defineEmits(['cancel', 'save']);

const staticRouteTables = computed(() => props.routingTables.filter(table => table.name !== 'all'));

const vContentSelect = {
  mounted: contentSelectDirective.inserted,
  updated: contentSelectDirective.componentUpdated,
  unmounted: contentSelectDirective.unbind,
};
</script>

<template>
<div class="modal-overlay" @click.self="editMode && $emit('cancel')">

  <div class="bg-white dark:bg-neutral-700 modal-panel modal-panel-480 form-settings-modal">
    <!-- Header -->
    <div class="modal-header dark:border-neutral-600">
      <h2 class="text-xl font-medium dark:text-neutral-200">{{ editMode ? 'Edit Static Route' : 'Add Static Route' }}</h2>
    </div>

    <!-- Body -->
    <div class="modal-body">

      <!-- Destination -->
      <div>
        <label class="text-sm font-medium dark:text-neutral-300">Destination (CIDR) *</label>
        <input v-model="form.destination" type="text" placeholder="e.g. 10.0.0.0/8 or default"
          class="w-full border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm mt-1" />
      </div>

      <!-- Next-hop mode selector -->
      <div>
        <label class="text-sm font-medium dark:text-neutral-300">Next-hop</label>
        <div class="flex gap-1 mt-1">
          <button @click="form.viaMode = 'manual'"
            :style="form.viaMode === 'manual'
              ? 'background:#2563eb;color:#fff;border:1px solid #2563eb;'
              : 'background:transparent;color:#6b7280;border:1px solid var(--light-control-border, #d1d5db);'"
            style="flex:1;padding:5px 0;border-radius:6px;font-size:12px;font-weight:500;cursor:pointer;">
            Manual IP
          </button>
          <button @click="form.viaMode = 'gateway'"
            :style="form.viaMode === 'gateway'
              ? 'background:#059669;color:#fff;border:1px solid #059669;'
              : 'background:transparent;color:#6b7280;border:1px solid var(--light-control-border, #d1d5db);'"
            style="flex:1;padding:5px 0;border-radius:6px;font-size:12px;font-weight:500;cursor:pointer;">
            Gateway
          </button>
          <button @click="form.viaMode = 'group'"
            :style="form.viaMode === 'group'
              ? 'background:#d97706;color:#fff;border:1px solid #d97706;'
              : 'background:transparent;color:#6b7280;border:1px solid var(--light-control-border, #d1d5db);'"
            style="flex:1;padding:5px 0;border-radius:6px;font-size:12px;font-weight:500;cursor:pointer;">
            GW Group
          </button>
        </div>
      </div>

      <!-- Manual IP + dev -->
      <template v-if="form.viaMode === 'manual'">
        <div>
          <label class="text-sm font-medium dark:text-neutral-300">Gateway IP (via)</label>
          <input v-model="form.gateway" type="text" placeholder="e.g. 10.255.255.1"
            class="w-full border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm mt-1" />
        </div>
        <div>
          <label class="text-sm font-medium dark:text-neutral-300">Interface (dev, optional)</label>
          <select v-content-select v-model="form.dev"
            class="w-full border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm mt-1">
            <option value="">— not specified —</option>
            <option v-for="iface in interfaces" :key="iface.name" :value="iface.name">{{ iface.label || iface.name }}</option>
          </select>
        </div>
      </template>

      <!-- Gateway selector -->
      <div v-if="form.viaMode === 'gateway'">
        <label class="text-sm font-medium dark:text-neutral-300">Gateway *</label>
        <select v-content-select v-model="form.gatewayId"
          class="w-full border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm mt-1">
          <option value="">— select gateway —</option>
          <option v-for="gw in gateways" :key="gw.id" :value="gw.id">
            {{ gw.name }} ({{ gw.interface }} → {{ gw.gatewayIP }})
          </option>
        </select>
        <p v-if="!editMode" class="text-xs text-gray-400 dark:text-neutral-500 mt-1">
          Route via is resolved from the gateway's IP. No automatic failover — use Gateway Group for failover.
        </p>
      </div>

      <!-- Gateway Group selector -->
      <div v-if="form.viaMode === 'group'">
        <label class="text-sm font-medium dark:text-neutral-300">Gateway Group * <span class="text-yellow-600 dark:text-yellow-400">(failover)</span></label>
        <select v-content-select v-model="form.gatewayGroupId"
          class="w-full border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm mt-1">
          <option value="">— select group —</option>
          <option v-for="grp in gatewayGroups" :key="grp.id" :value="grp.id">
            {{ grp.name }}
          </option>
        </select>
        <p v-if="!editMode" class="text-xs text-gray-400 dark:text-neutral-500 mt-1">
          Tier 1 gateway is used by default. When tier 1 goes down, route automatically switches to tier 2 (after 30 s on recovery).
        </p>
      </div>

      <!-- Metric + Table -->
      <div class="form-pair">
        <div>
          <label class="text-sm font-medium dark:text-neutral-300">Metric</label>
          <input v-model="form.metric" type="number" placeholder="optional"
            class="w-full border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm mt-1" />
        </div>
        <div style="flex:1;">
          <label class="text-sm font-medium dark:text-neutral-300">Table</label>
          <select v-content-select v-if="staticRouteTables.length > 0" v-model="form.table"
            class="w-full border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm mt-1">
            <option v-for="t in staticRouteTables" :key="t.name" :value="t.name">
              {{ t.name }}{{ t.id !== null ? ' (' + t.id + ')' : '' }}
            </option>
          </select>
          <input v-else v-model="form.table" type="text" placeholder="main"
            class="w-full border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm mt-1" />
        </div>
      </div>

      <!-- Description -->
      <div>
        <label class="text-sm font-medium dark:text-neutral-300">Description</label>
        <input v-model="form.description" type="text" placeholder="optional"
          class="w-full border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm mt-1" />
      </div>

      <!-- Buttons -->
      <div class="flex gap-2" style="justify-content:flex-end;">
        <button @click="$emit('cancel')"
          class="px-4 py-2 bg-gray-200 dark:bg-neutral-600 dark:text-neutral-200 rounded text-sm font-medium transition modal-action modal-action-cancel">
          Cancel
        </button>
        <button @click="$emit('save')"
          class="px-4 py-2 text-white rounded text-sm font-medium transition"
          :class="editMode ? 'bg-blue-600 modal-action modal-action-save' : 'bg-green-600'">
          {{ editMode ? 'Save Changes' : 'Add Route' }}
        </button>
      </div>
    </div>
  </div>
</div>
</template>
