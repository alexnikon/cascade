<script setup>
import { computed } from 'vue';
import { contentSelectDirective } from '../../../www/js/select-width.js';

defineOptions({ compatConfig: { MODE: 3 } });
const props = defineProps({
  form: { type: Object, required: true },
  editMode: Boolean,
  firewallInterfaces: { type: Array, required: true },
  aliases: { type: Array, required: true },
  portAliases: { type: Array, required: true },
  gateways: { type: Array, required: true },
  gatewayGroups: { type: Array, required: true },
});
defineEmits(['cancel', 'save']);

const addressAliases = computed(() => props.aliases.filter(alias => alias.type !== 'port' && alias.type !== 'port-group'));
const vContentSelect = {
  mounted: contentSelectDirective.inserted,
  updated: contentSelectDirective.componentUpdated,
  unmounted: contentSelectDirective.unbind,
};
</script>

<template>
<div
  class="modal-overlay"
 >
  <div class="bg-white dark:bg-neutral-700 modal-panel modal-panel-lg firewall-rule-panel">
    <div class="modal-header dark:border-neutral-600">
      <h2 class="text-xl font-medium dark:text-neutral-200">{{ editMode ? 'Edit Firewall Rule' : 'Add Firewall Rule' }}</h2>
    </div>
    <div class="modal-body">

      <!-- Name -->
      <div>
        <label class="text-sm font-medium dark:text-neutral-300">Name</label>
        <input v-model="form.name" type="text" :placeholder="editMode ? undefined : 'e.g. Block RU traffic'"
          class="w-full border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm mt-1" />
      </div>

      <!-- Interface + Protocol -->
      <div class="flex gap-3">
        <div class="flex-1">
          <label class="text-sm font-medium dark:text-neutral-300">Interface</label>
          <select v-content-select v-model="form.interface"
            class="w-full border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm mt-1">
            <option value="any">any</option>
            <option v-for="iface in firewallInterfaces" :key="iface.name" :value="iface.name">{{ iface.label || iface.name }}</option>
          </select>
        </div>
        <div class="flex-1">
          <label class="text-sm font-medium dark:text-neutral-300">Protocol</label>
          <select v-content-select v-model="form.protocol"
            class="w-full border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm mt-1">
            <option value="any">any</option>
            <option value="tcp">tcp</option>
            <option value="udp">udp</option>
            <option value="tcp/udp">tcp/udp</option>
            <option value="icmp">icmp</option>
          </select>
        </div>
      </div>

      <div v-for="side in ['source', 'destination']" :key="side" class="firewall-rule-group">
        <div class="text-xs font-semibold text-gray-500 dark:text-neutral-400 uppercase mb-2">{{ side === 'source' ? 'Source' : 'Destination' }}</div>
        <div class="flex gap-2">
          <select v-content-select v-model="form[side].type"
            class="border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm">
            <option value="any">Any</option>
            <option value="alias">Alias</option>
            <option value="cidr">CIDR</option>
          </select>
          <select v-content-select v-if="form[side].type === 'alias'" v-model="form[side].aliasId"
            class="flex-1 border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm">
            <option value="">— select alias —</option>
            <option v-for="a in addressAliases" :key="a.id" :value="a.id">{{ a.name }}</option>
          </select>
          <input v-if="form[side].type === 'cidr'" v-model="form[side].value"
            type="text" placeholder="10.0.0.0/8"
            :class="editMode ? 'firewall-endpoint-input' : 'py-2'"
            class="flex-1 border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 text-sm" />
        </div>
        <label v-if="form[side].type !== 'any'" class="flex items-center gap-2 text-sm text-gray-600 dark:text-neutral-400 mt-2">
          <input type="checkbox" v-model="form[side].invert"> Invert (NOT)
        </label>
        <!-- Port match -->
        <div class="mt-2">
          <div class="flex items-center gap-1" style="margin-bottom:4px;">
            <span class="text-xs text-gray-400 dark:text-neutral-500" style="margin-right:4px;">{{ side === 'source' ? 'Src port:' : 'Dst port:' }}</span>
            <button @click="form[side].portMode = ''"
              :class="{ 'is-selected': form[side].portMode === '' }"
              :aria-pressed="String(form[side].portMode === '')"
              class="firewall-choice firewall-choice-neutral text-xs rounded font-medium" style="padding:2px 8px;">Any</button>
            <button @click="form[side].portMode = 'plain'"
              :class="{ 'is-selected': form[side].portMode === 'plain' }"
              :aria-pressed="String(form[side].portMode === 'plain')"
              class="firewall-choice firewall-choice-blue text-xs rounded font-medium" style="padding:2px 8px;">Port</button>
            <button @click="form[side].portMode = 'alias'"
              :class="{ 'is-selected': form[side].portMode === 'alias' }"
              :aria-pressed="String(form[side].portMode === 'alias')"
              class="firewall-choice firewall-choice-purple text-xs rounded font-medium" style="padding:2px 8px;">Alias</button>
          </div>
          <input v-if="form[side].portMode === 'plain'" v-model="form[side].port"
            type="text" :placeholder="side === 'source' ? 'e.g. 80, 443, or 8000-8090' : 'e.g. 443 or 8080-8090'"
            class="w-full border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-1 text-sm" />
          <select v-content-select v-if="form[side].portMode === 'alias'" v-model="form[side].portAliasId"
            class="w-full border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-1 text-sm">
            <option value="">— select port alias —</option>
            <option v-for="a in portAliases" :key="a.id" :value="a.id">{{ a.name }}</option>
          </select>
        </div>
      </div>

      <!-- Action -->
      <div class="firewall-rule-group">
        <div class="text-xs font-semibold text-gray-500 dark:text-neutral-400 uppercase mb-2">Action</div>
        <div class="flex gap-2 mb-3">
          <button @click="form.action = 'accept'"
            :class="{ 'is-selected': form.action === 'accept' }"
              :aria-pressed="String(form.action === 'accept')"
            class="firewall-choice firewall-choice-green text-sm font-semibold rounded" style="padding:6px 16px;">ACCEPT</button>
          <button @click="form.action = 'drop'"
            :class="{ 'is-selected': form.action === 'drop' }"
              :aria-pressed="String(form.action === 'drop')"
            class="firewall-choice firewall-choice-red text-sm font-semibold rounded" style="padding:6px 16px;">DROP</button>
          <button @click="form.action = 'reject'"
            :class="{ 'is-selected': form.action === 'reject' }"
              :aria-pressed="String(form.action === 'reject')"
            class="firewall-choice firewall-choice-orange text-sm font-semibold rounded" style="padding:6px 16px;">REJECT</button>
        </div>
        <!-- Gateway (only for ACCEPT) -->
        <div v-if="form.action === 'accept'">
          <label class="text-sm font-medium dark:text-neutral-300">Gateway (optional — for PBR)</label>
          <label class="flex items-center gap-2 mt-1 mb-2 text-sm text-gray-600 dark:text-neutral-400">
            <input type="checkbox" v-model="form.useGroup"> Use Gateway Group
          </label>
          <select v-content-select v-if="!form.useGroup" v-model="form.gatewayId"
            class="w-full border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm">
            <option value="">— none (plain ACCEPT) —</option>
            <option v-for="g in gateways" :key="g.id" :value="g.id">{{ g.name }} ({{ g.gatewayIP }})</option>
          </select>
          <select v-content-select v-else v-model="form.gatewayGroupId"
            class="w-full border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm">
            <option value="">— none —</option>
            <option v-for="g in gatewayGroups" :key="g.id" :value="g.id">{{ g.name }}</option>
          </select>
          <!-- Fallback option — only when a gateway is selected -->
          <label v-if="form.useGroup ? !!form.gatewayGroupId : !!form.gatewayId"
            class="flex items-center gap-2 mt-2 text-sm text-gray-600 dark:text-neutral-400">
            <input type="checkbox" v-model="form.fallbackToDefault">
            <span>Fallback to default gateway when down</span>
          </label>
          <p v-if="form.useGroup ? !!form.gatewayGroupId : !!form.gatewayId"
            class="text-xs text-gray-400 dark:text-neutral-500 mt-1">
            <span v-if="form.fallbackToDefault">If gateway goes down, traffic will be routed via the system default gateway. Restored 30s after recovery.</span>
            <span v-else>If gateway goes down, traffic matching this rule will be blackholed (dropped).</span>
          </p>
          <!-- Also policy-route traffic generated by this server itself -->
          <label v-if="form.useGroup ? !!form.gatewayGroupId : !!form.gatewayId"
            class="flex items-center gap-2 mt-2 text-sm text-gray-600 dark:text-neutral-400">
            <input type="checkbox" v-model="form.applyToLocal">
            <span>Also apply to traffic from this server</span>
          </label>
          <p v-if="form.useGroup ? !!form.gatewayGroupId : !!form.gatewayId"
            class="text-xs text-gray-400 dark:text-neutral-500 mt-1">
            <span v-if="form.applyToLocal">Matching packets originating on this server are marked in the OUTPUT hook and use the same gateway. Tunnel transport traffic is never marked.</span>
            <span v-else>Only forwarded traffic (from peers and site-to-site links) uses this gateway.</span>
          </p>
        </div>
      </div>

      <!-- Log + Comment -->
      <div class="flex gap-3 items-start">
        <label class="flex items-center gap-2 text-sm text-gray-600 dark:text-neutral-400 mt-2 whitespace-nowrap">
          <input type="checkbox" v-model="form.log"> Log
        </label>
        <div class="flex-1">
          <input v-model="form.comment" type="text" placeholder="Comment (optional)"
            class="w-full border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm" />
        </div>
      </div>

    </div>
    <div class="modal-footer dark:border-neutral-600">
      <button @click="$emit('cancel')"
        class="bg-gray-200 dark:bg-neutral-600 text-gray-700 dark:text-neutral-200 rounded-lg font-medium text-sm btn modal-action modal-action-cancel">
        Cancel
      </button>
      <button @click="$emit('save')"
        :class="{ 'modal-action modal-action-save': editMode }"
        class="bg-blue-600 text-white rounded-lg font-medium text-sm btn">
        {{ editMode ? 'Save' : 'Create Rule' }}
      </button>
    </div>
  </div>
</div>
</template>
