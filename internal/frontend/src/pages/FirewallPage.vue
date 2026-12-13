<script setup>
import RowAction from '../components/RowAction.vue';
import { useTemplateRef, watch } from 'vue';
import Sortable from 'sortablejs';
import FirewallRuleDialog from './firewall/FirewallRuleDialog.vue';
import FirewallSeparatorDialog from './firewall/FirewallSeparatorDialog.vue';

defineProps({
  firewallRules: { type: Array, required: true },
  firewallRulesLoading: Boolean,
  firewallPending: Boolean,
  theme: { type: String, required: true },
  sepRowStyle: { type: Function, required: true },
  aliasLabel: { type: Function, required: true },
  firewallEndpointLabel: { type: Function, required: true },
  firewallGatewayLabel: { type: Function, required: true },
  firewallActionStyle: { type: Function, required: true },
  firewallCreate: { type: Object, required: true },
  firewallEdit: { type: Object, required: true },
  firewallInterfaces: { type: Array, required: true },
  aliases: { type: Array, required: true },
  portAliases: { type: Array, required: true },
  gateways: { type: Array, required: true },
  gatewayGroups: { type: Array, required: true },
  separatorEdit: { type: Object, required: true },
  separatorEditId: String,
  separatorColors: { type: Array, required: true },
});
const emit = defineEmits([
  'open-alias', 'show-alias-tooltip', 'hide-alias-tooltip', 'move-rule',
  'edit-separator', 'delete-rule', 'edit-rule', 'toggle-rule', 'save-default-policy',
  'reorder-rules', 'create-rule', 'save-rule', 'save-separator',
]);
const defaultPolicy = defineModel('defaultPolicy', { type: String });
const showFirewallCreate = defineModel('showFirewallCreate', { type: Boolean });
const showFirewallEdit = defineModel('showFirewallEdit', { type: Boolean });
const showSeparatorModal = defineModel('showSeparatorModal', { type: Boolean });


const rulesBody = useTemplateRef('rulesBody');
watch(rulesBody, (tbody, _, onCleanup) => {
  if (!tbody) return;
  let originalNextSibling;
  const sortable = Sortable.create(tbody, {
    handle: '.drag-handle',
    draggable: 'tr[data-id]',
    animation: 150,
    ghostClass: 'fw-drag-ghost',
    forceFallback: true,
    fallbackTolerance: 0,
    onStart({ item }) {
      originalNextSibling = item.nextSibling;
    },
    onEnd({ item, oldIndex, newIndex }) {
      if (oldIndex === newIndex) return;
      const ids = Array.from(tbody.querySelectorAll('tr[data-id]'), row => row.dataset.id);
      // Restore Vue's DOM order until the server returns the updated list.
      tbody.insertBefore(item, originalNextSibling);
      emit('reorder-rules', ids);
    },
  });
  onCleanup(() => sortable.destroy());
}, { flush: 'post' });
</script>

<template>
<div style="display:flex; flex-direction:column; gap:16px; padding-bottom:24px;">

  <!-- Pending changes banner -->
  <div v-if="firewallPending"
    class="firewall-pending-notice" role="status">
    <span style="font-size:1.1rem;">⚠️</span>
    <span class="firewall-pending-message">
      You have <strong>unapplied firewall changes</strong>. The kernel still uses the last applied ruleset.
      Click <strong>Apply ▶</strong> to activate, or <strong>Discard</strong> to revert.
    </span>
  </div>

  <p class="text-sm text-gray-500 dark:text-neutral-400">
    Rules are evaluated top-to-bottom. Use ACCEPT + Gateway for Policy-Based Routing (PBR). Use DROP/REJECT to block traffic.
  </p>

  <!-- Loading -->
  <div v-if="firewallRulesLoading" class="text-gray-500 dark:text-neutral-400 text-sm">Loading...</div>

  <!-- Empty -->
  <div v-else-if="!firewallRules.length" class="text-gray-500 dark:text-neutral-400 text-sm" style="padding:24px 0;">
    No firewall rules yet. Add a rule to filter or steer traffic.
  </div>

  <!-- Table -->
  <div v-else class="content-panel bg-white dark:bg-neutral-700 rounded-lg overflow-hidden" style="border:1px solid var(--light-divider, #e5e7eb);">
    <table class="w-full text-sm">
      <thead>
        <tr class="bg-gray-50 dark:bg-neutral-600 text-gray-500 dark:text-neutral-400 text-xs uppercase">
          <th class="drag-column" style="padding:10px 4px;"></th>
          <th class="text-center font-medium" style="padding:10px 8px; width:36px;">#</th>
          <th class="text-center font-medium" style="padding:10px 8px; width:36px;">En</th>
          <th class="text-left font-medium tc">Name</th>
          <th class="text-left font-medium tc">Iface</th>
          <th class="text-left font-medium tc">Proto</th>
          <th class="text-left font-medium tc">Source</th>
          <th class="text-left font-medium tc">Destination</th>
          <th class="text-center font-medium tc">Action</th>
          <th class="text-left font-medium tc">Gateway</th>
          <th class="tc"></th>
        </tr>
      </thead>
      <tbody id="fw-rules-tbody" ref="rulesBody">
        <template v-for="rule in firewallRules" :key="rule.id">

          <!-- Separator row -->
          <tr v-if="rule.ruleType === 'separator'" :data-id="rule.id" class="dark:border-neutral-600" style="border-top-width:1px;">
            <td class="drag-column drag-handle" style="padding:0 2px;">⠿</td>
            <td colspan="10" style="padding:0;">
              <div :style="sepRowStyle(rule.separatorColor)"
                style="padding:6px 10px; display:flex; align-items:center; gap:8px;">
                <span style="font-size:0.7rem; opacity:0.5; user-select:none;">▸</span>
                <span :style="theme === 'dark' ? 'color:var(--light-control-border, #d1d5db);' : 'color:#374151;'"
                  style="font-weight:600; font-size:0.78rem; text-transform:uppercase; letter-spacing:0.06em; flex:1;">
                  {{ rule.name }}
                </span>
                <RowAction action="up" label="Move up" @click="$emit('move-rule', rule, 'up')" />
                <RowAction action="down" label="Move down" @click="$emit('move-rule', rule, 'down')" />
                <RowAction action="edit" label="Edit separator" @click="$emit('edit-separator', rule)" />
                <RowAction action="delete" label="Delete separator" @click="$emit('delete-rule', rule)" />
              </div>
            </td>
          </tr>

          <!-- Regular rule row -->
          <tr v-else :data-id="rule.id"
            :class="rule.enabled ? '' : 'opacity-50'"
            class="dark:border-neutral-600" style="border-top-width:1px;">
            <td class="drag-column drag-handle" style="padding:10px 2px;">⠿</td>
            <!-- Order -->
            <td class="text-center text-gray-400 dark:text-neutral-500 text-xs font-mono" style="padding:10px 8px;">{{ rule.order }}</td>
            <!-- Enabled dot -->
            <td class="text-center" style="padding:10px 8px;">
              <span :style="rule.enabled ? 'background:#22c55e;' : 'background:#9ca3af;'"
                style="display:inline-block; width:10px; height:10px; border-radius:50%;"></span>
            </td>
            <!-- Name -->
            <td class="dark:text-neutral-200 font-medium tc" style=" max-width:120px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
              {{ rule.name || '—' }}
            </td>
            <!-- Interface -->
            <td class="font-mono text-xs text-gray-600 dark:text-neutral-400 tc">
              {{ rule.interface === 'any' ? '*' : rule.interface }}
            </td>
            <!-- Protocol -->
            <td class="font-mono text-xs text-gray-600 dark:text-neutral-400 tc">
              {{ rule.protocol === 'any' ? '*' : rule.protocol }}
            </td>
            <!-- Source -->
            <td class="text-xs tc" style="max-width:160px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
              <span v-if="rule.source && rule.source.invert" style="color:#ef4444; font-weight:600;">! </span>
              <span v-if="rule.source && rule.source.type === 'alias'"
                class="font-semibold rounded"
                style="padding:2px 8px; display:inline-block; background:var(--badge-purple-bg); color:var(--badge-purple-text); cursor:pointer;"
                title="Click to edit alias"
                @click.stop="$emit('open-alias', rule.source.aliasId)"
                @mouseenter="$emit('show-alias-tooltip', $event, rule.source.aliasId)"
                @mouseleave="$emit('hide-alias-tooltip')">
                {{ aliasLabel(rule.source.aliasId) }}
              </span>
              <span v-else class="font-mono text-gray-600 dark:text-neutral-400">{{ firewallEndpointLabel(rule.source) }}</span>
              <span v-if="rule.source && rule.source.portAliasId"
                class="ui-badge font-semibold rounded ml-1"
                style="padding:1px 6px; display:inline-block; background:var(--badge-purple-bg); color:var(--badge-purple-text); font-size:0.65rem;">
                :{{ aliasLabel(rule.source.portAliasId) }}
              </span>
              <span v-else-if="rule.source && rule.source.port" class="text-gray-400 font-mono">:{{ rule.source.port }}</span>
            </td>
            <!-- Destination -->
            <td class="text-xs tc" style="max-width:160px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
              <span v-if="rule.destination && rule.destination.invert" style="color:#ef4444; font-weight:600;">! </span>
              <span v-if="rule.destination && rule.destination.type === 'alias'"
                class="font-semibold rounded"
                style="padding:2px 8px; display:inline-block; background:var(--badge-purple-bg); color:var(--badge-purple-text); cursor:pointer;"
                title="Click to edit alias"
                @click.stop="$emit('open-alias', rule.destination.aliasId)"
                @mouseenter="$emit('show-alias-tooltip', $event, rule.destination.aliasId)"
                @mouseleave="$emit('hide-alias-tooltip')">
                {{ aliasLabel(rule.destination.aliasId) }}
              </span>
              <span v-else class="font-mono text-gray-600 dark:text-neutral-400">{{ firewallEndpointLabel(rule.destination) }}</span>
              <span v-if="rule.destination && rule.destination.portAliasId"
                class="ui-badge font-semibold rounded ml-1"
                style="padding:1px 6px; display:inline-block; background:var(--badge-purple-bg); color:var(--badge-purple-text); font-size:0.65rem;">
                :{{ aliasLabel(rule.destination.portAliasId) }}
              </span>
              <span v-else-if="rule.destination && rule.destination.port" class="text-gray-400 font-mono">:{{ rule.destination.port }}</span>
            </td>
            <!-- Action badge -->
            <td class="text-center tc">
              <span class="ui-badge text-xs font-bold rounded" :style="firewallActionStyle(rule.action, rule.enabled)" style="padding:3px 8px;">
                {{ rule.action ? rule.action.toUpperCase() : '—' }}
              </span>
            </td>
            <!-- Gateway -->
            <td class="text-xs text-gray-600 dark:text-neutral-400 tc" style=" max-width:100px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
              {{ firewallGatewayLabel(rule) }}
            </td>
            <!-- Actions -->
            <td style="padding:10px 8px;">
              <div class="row-actions">
                <RowAction action="up" label="Move up" @click="$emit('move-rule', rule, 'up')" />
                <RowAction action="down" label="Move down" @click="$emit('move-rule', rule, 'down')" />
                <RowAction action="edit" label="Edit rule" @click="$emit('edit-rule', rule)" />
                <RowAction action="delete" label="Delete rule" @click="$emit('delete-rule', rule)" />
                <button type="button" role="switch" aria-label="Rule enabled" :aria-checked="String(rule.enabled)"
                  @click="$emit('toggle-rule', rule)" :title="rule.enabled ? 'Disable rule' : 'Enable rule'"
                  class="rule-switch rounded-full w-10 h-6 bg-gray-200 dark:bg-neutral-400">
                  <span class="block rounded-full w-4 h-4 m-1 bg-white"></span>
                </button>
              </div>
            </td>
          </tr>

        </template>
      </tbody>
    </table>
  </div>

  <!-- Default Policy -->
  <div class="content-panel bg-white dark:bg-neutral-700 rounded-lg"
    style="border:1px solid var(--light-divider, #e5e7eb); padding:16px; display:flex; align-items:center; justify-content:space-between; gap:16px; flex-wrap:wrap;">
    <div>
      <span class="text-sm font-medium dark:text-neutral-200">Default policy</span>
      <p class="text-xs text-gray-500 dark:text-neutral-400" style="margin-top:4px;">
        Applied to forward traffic not matched by any rule above.
      </p>
    </div>
    <div class="flex items-center" style="gap:12px; flex-shrink:0;">
      <select v-content-select v-model="defaultPolicy" @change="$emit('save-default-policy')"
        class="border rounded text-sm dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200"
        style="padding:6px 10px;">
        <option value="accept">Accept</option>
        <option value="drop">Drop</option>
      </select>
      <span v-if="defaultPolicy === 'drop'"
        class="text-xs font-medium" style="color:#dc2626;">
        Unmatched traffic will be silently dropped
      </span>
    </div>
  </div>

  <firewall-rule-dialog v-if="showFirewallCreate" :form="firewallCreate"
    :firewall-interfaces="firewallInterfaces" :aliases="aliases" :port-aliases="portAliases"
    :gateways="gateways" :gateway-groups="gatewayGroups"
    @cancel="showFirewallCreate = false" @save="$emit('create-rule')" />
  <firewall-rule-dialog v-if="showFirewallEdit" edit-mode :form="firewallEdit"
    :firewall-interfaces="firewallInterfaces" :aliases="aliases" :port-aliases="portAliases"
    :gateways="gateways" :gateway-groups="gatewayGroups"
    @cancel="showFirewallEdit = false" @save="$emit('save-rule')" />
  <Teleport to="#app">
    <firewall-separator-dialog v-if="showSeparatorModal" :form="separatorEdit"
      :edit-mode="Boolean(separatorEditId)" :colors="separatorColors" :row-style="sepRowStyle"
      @cancel="showSeparatorModal = false" @save="$emit('save-separator')" />
  </Teleport>
</div>
</template>

<style scoped>
.drag-column { width: 24px; }
.drag-handle {
  cursor: grab;
  text-align: center;
  color: #9ca3af;
  user-select: none;
}
.drag-handle:active { cursor: grabbing; }

@media (pointer: coarse) {
  .drag-column { width: 40px; min-width: 40px; }
  .drag-handle { touch-action: none; }
}
</style>
