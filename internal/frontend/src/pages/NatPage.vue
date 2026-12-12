<script setup>
import { contentSelectDirective } from '../../www/js/select-width.js';

defineOptions({ compatConfig: { MODE: 3 } });
defineProps({
  activeNatTab: { type: String, required: true },
  natRules: { type: Array, required: true },
  dnatRules: { type: Array, required: true },
  natInterfaces: { type: Array, required: true },
  aliases: { type: Array, required: true },
  ipAliases: { type: Array, required: true },
  natRulesLoading: Boolean,
  dnatLoading: Boolean,
  dnatEditMode: Boolean,
  portPool: String,
  portInPool: { type: Function, required: true },
  natRuleTypeLabel: { type: Function, required: true },
});
defineEmits([
  'open-alias', 'show-alias-tooltip', 'hide-alias-tooltip', 'open-interface',
  'edit-outbound', 'delete-outbound', 'toggle-outbound', 'create-outbound', 'save-outbound',
  'edit-forwarding', 'delete-forwarding', 'toggle-forwarding', 'save-forwarding',
]);

const showNatRuleCreate = defineModel('showNatRuleCreate', { type: Boolean, required: true });
const showNatRuleEdit = defineModel('showNatRuleEdit', { type: Boolean, required: true });
const showDnatModal = defineModel('showDnatModal', { type: Boolean, required: true });
const natRuleCreate = defineModel('natRuleCreate', { type: Object, required: true });
const natRuleEdit = defineModel('natRuleEdit', { type: Object, required: true });
const dnatForm = defineModel('dnatForm', { type: Object, required: true });

const vContentSelect = {
  mounted: contentSelectDirective.inserted,
  updated: contentSelectDirective.componentUpdated,
  unmounted: contentSelectDirective.unbind,
};
</script>

<template>
<!-- NAT Page                                                       -->
<!-- ============================================================== -->
<div class="nat-page">

  <!-- ── OUTBOUND NAT TAB ──────────────────────────────────────── -->
  <div v-if="activeNatTab === 'outbound'" style="display:flex; flex-direction:column; gap:16px;">

    <!-- Header -->
    <div class="flex items-center justify-between">
      <div>
        <h2 class="text-xl font-semibold dark:text-neutral-200">Outbound NAT Rules</h2>
        <p class="text-sm text-gray-500 dark:text-neutral-400 mt-1">
          Source NAT (POSTROUTING) — rewrite source IP of outgoing packets.
        </p>
      </div>

    </div>

    <!-- Loading state -->
    <div v-if="natRulesLoading" class="text-sm text-gray-400 dark:text-neutral-400" style="padding:16px 0;">
      Loading...
    </div>

    <!-- Empty state -->
    <div v-if="!natRulesLoading && natRules.length === 0"
      class="content-panel text-center text-gray-400 dark:text-neutral-500 rounded-lg bg-gray-50 dark:bg-neutral-800 empty-state">
      No NAT rules configured. Click <strong>+ Add Rule</strong> to create one.
    </div>

    <!-- Rules list -->
    <div v-if="natRules.length > 0"
      class="content-panel bg-white dark:bg-neutral-800 rounded-lg shadow-sm mobile-dense-list"
      style="overflow:hidden;">

      <!-- Table header -->
      <div class="flex items-center text-xs font-semibold text-gray-500 dark:text-neutral-400"
        style="padding:8px 16px; border-bottom:1px solid var(--list-separator);">
        <span style="width:16px; flex-shrink:0;"></span>
        <span style="flex:2; padding-left:12px;">Name</span>
        <span style="flex:2;">Source</span>
        <span style="flex:1.5;">Out Interface</span>
        <span style="flex:2;">NAT Type</span>
        <span style="flex:2;" class="text-gray-400 dark:text-neutral-500">Comment</span>
        <span style="width:72px; flex-shrink:0;"></span>
      </div>

      <!-- Rule rows -->
      <div v-for="(rule, idx) in natRules" :key="rule.id"
        class="flex items-center"
        :style="idx > 0 ? 'border-top:1px solid var(--list-separator);' : ''"
        style="padding:12px 16px; gap:0;">

        <!-- Enable/disable dot -->
        <span
          :class="rule.auto ? '' : 'cursor-pointer'"
          class="shrink-0"
          :title="rule.auto ? 'Managed by interface' : (rule.enabled ? 'Disable' : 'Enable')"
          @click="rule.auto ? null : $emit('toggle-outbound', rule)">
          <span v-if="rule.enabled"
            style="display:inline-block;width:12px;height:12px;border-radius:50%;background:#22c55e;box-shadow:0 0 0 2px #bbf7d0;"></span>
          <span v-else
            style="display:inline-block;width:12px;height:12px;border-radius:50%;background:var(--light-control-border, #d1d5db);border:2px solid #9ca3af;"></span>
        </span>

        <!-- Name + auto badge -->
        <div style="flex:2; padding-left:12px; min-width:0; display:flex; align-items:center; gap:6px;">
          <div class="font-medium dark:text-neutral-200 truncate">{{ rule.name }}</div>
          <span v-if="rule.auto"
            class="ui-badge text-xs font-semibold rounded"
            style="padding:1px 6px; background:var(--badge-indigo-bg); color:var(--badge-indigo-text); flex-shrink:0;">auto</span>
        </div>

        <!-- Source -->
        <div style="flex:2; min-width:0;">
          <template v-if="rule.sourceAliasId">
            <span class="ui-badge text-xs font-semibold rounded"
              style="padding:2px 8px; display:inline-block; background:var(--badge-purple-bg); color:var(--badge-purple-text); cursor:pointer;"
              title="Click to edit alias"
              @click.stop="$emit('open-alias', rule.sourceAliasId)"
              @mouseenter="$emit('show-alias-tooltip', $event, rule.sourceAliasId)"
              @mouseleave="$emit('hide-alias-tooltip')">
              {{ (aliases.find(a => a.id === rule.sourceAliasId) || {}).name || rule.sourceAliasId }}
            </span>
          </template>
          <template v-else-if="rule.source">
            <span class="font-mono text-sm dark:text-neutral-300">{{ rule.source }}</span>
          </template>
          <template v-else>
            <span class="ui-badge text-xs rounded-full font-medium"
              style="padding:2px 8px; display:inline-block; background:var(--badge-neutral-bg); color:var(--badge-neutral-text);">
              any
            </span>
          </template>
        </div>

        <!-- Out Interface -->
        <div style="flex:1.5; min-width:0;">
          <span class="font-mono text-sm font-medium dark:text-neutral-200">{{ rule.outInterface }}</span>
          <span v-if="rule.auto" class="text-xs text-gray-400 dark:text-neutral-500"> (runtime)</span>
        </div>

        <!-- NAT Type badge -->
        <div style="flex:2; min-width:0;">
          <span class="ui-badge text-xs rounded-full font-medium"
            style="padding:2px 8px; display:inline-block;"
            :style="rule.type === 'MASQUERADE'
              ? 'background:var(--badge-blue-bg); color:var(--badge-blue-text);'
              : 'background:var(--badge-orange-bg); color:var(--badge-orange-text);'">
            {{ natRuleTypeLabel(rule) }}
          </span>
        </div>

        <!-- Comment -->
        <div style="flex:2; min-width:0;">
          <span v-if="rule.comment" class="text-xs text-gray-400 dark:text-neutral-500 truncate" style="display:block;">
            {{ rule.comment }}
          </span>
          <span v-else class="text-gray-300 dark:text-neutral-600">—</span>
        </div>

        <!-- Actions -->
        <div style="width:80px; flex-shrink:0; display:flex; gap:4px; justify-content:flex-end;">
          <!-- Auto rule: link to interface -->
          <template v-if="rule.auto">
            <button @click="$emit('open-interface', rule.interfaceId)"
              class="text-indigo-600 dark:text-indigo-400"
              style="background:none; border:none; cursor:pointer; padding:4px 6px; font-size:12px; white-space:nowrap;"
              title="Edit interface to disable auto NAT">→ iface</button>
          </template>
          <!-- Manual rule: edit + delete -->
          <template v-else>
            <button @click="$emit('edit-outbound', rule)"
              class="text-blue-600 dark:text-blue-400"
              style="background:none; border:none; cursor:pointer; padding:4px 6px; font-size:14px;"
              title="Edit rule">✎</button>
            <button @click="$emit('delete-outbound', rule)"
              class="button-danger icon-delete rounded transition"
              style="border:none; cursor:pointer; padding:6px;"
              title="Delete rule">
              <svg class="w-4 h-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
          </template>
        </div>
      </div>
    </div>

  </div><!-- /outbound tab -->

  <!-- ── PORT FORWARDING TAB ───────────────────────────────────── -->
  <div v-if="activeNatTab === 'portforward'" style="display:flex; flex-direction:column; gap:16px;">

    <!-- Header -->
    <div class="content-panel bg-white dark:bg-neutral-700 rounded-lg shadow" style="padding:16px 24px 24px;">
      <div class="flex items-center justify-between mb-2">
        <div>
          <h2 class="text-lg font-semibold dark:text-neutral-100">Port Forwarding</h2>
          <p class="text-sm text-gray-500 dark:text-neutral-400" style="margin-top:4px;">
            Redirect inbound traffic to another server (DNAT). Client → this server → destination.
          </p>
        </div>

      </div>
    </div>

    <!-- Loading -->
    <div v-if="dnatLoading" class="text-sm text-gray-400 dark:text-neutral-400" style="padding:16px 0;">
      Loading...
    </div>

    <!-- Empty -->
    <div v-else-if="!dnatRules.length"
      class="content-panel bg-white dark:bg-neutral-700 rounded-lg shadow text-center text-gray-400 dark:text-neutral-400"
      style="padding:40px 0;">
      No rules yet. Click "+ Add Rule" to forward a port to another server.
    </div>

    <!-- Rules table -->
    <div v-else class="content-panel bg-white dark:bg-neutral-700 rounded-lg shadow overflow-hidden">
      <table class="w-full text-sm">
        <thead>
          <tr style="border-bottom:1px solid var(--list-separator);" class="text-left text-gray-500 dark:text-neutral-400">
            <th class="px-4 py-3 font-medium">Name</th>
            <th class="px-4 py-3 font-medium">Protocol</th>
            <th class="px-4 py-3 font-medium">Interface</th>
            <th class="px-4 py-3 font-medium">In Port</th>
            <th class="px-4 py-3 font-medium">Destination</th>
            <th class="px-4 py-3 font-medium">Comment</th>
            <th class="px-4 py-3 font-medium">SNAT</th>
            <th class="px-4 py-3 font-medium">Status</th>
            <th class="px-4 py-3 font-medium"></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="rule in dnatRules" :key="rule.id"
            class="nat-forward-row" style="border-bottom:1px solid var(--list-separator);"
            :style="!rule.enabled ? 'opacity:0.5' : ''">
            <td class="px-4 py-3 dark:text-neutral-200 font-medium">{{ rule.name }}</td>
            <td class="px-4 py-3">
              <span class="ui-badge text-xs font-mono bg-gray-100 dark:bg-neutral-600 dark:text-neutral-200 rounded px-2 py-1">
                {{ rule.protocol.toUpperCase() }}
              </span>
            </td>
            <td class="px-4 py-3 text-gray-500 dark:text-neutral-400 text-xs font-mono">
              <span v-if="rule.inInterface" class="bg-gray-100 dark:bg-neutral-600 dark:text-neutral-200 rounded px-2 py-1">{{ rule.inInterface }}</span>
              <span v-else class="text-gray-400 dark:text-neutral-500">any</span>
            </td>
            <td class="px-4 py-3 dark:text-neutral-200 font-mono">{{ rule.inPort }}</td>
            <td class="px-4 py-3 dark:text-neutral-200 font-mono">
              <span v-if="rule.dest && rule.dest !== rule.destIP" :title="'Resolved: ' + rule.destIP">{{ rule.dest }}</span>
              <span v-else>{{ rule.destIP }}</span>
              :{{ rule.destPort || rule.inPort }}
              <span v-if="rule.dest && rule.dest !== rule.destIP" class="text-xs text-gray-400 dark:text-neutral-500 font-sans">({{ rule.destIP }})</span>
            </td>
            <td class="px-4 py-3 text-gray-500 dark:text-neutral-400 text-xs">{{ rule.comment }}</td>
            <td class="px-4 py-3">
              <span v-if="rule.masquerade"
                title="Source NAT enabled — replies route back through this server"
                class="ui-badge text-xs font-mono bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300 rounded px-2 py-1">
                MASQ
              </span>
              <span v-else title="Source NAT disabled" class="text-gray-300 dark:text-neutral-600 text-xs">—</span>
            </td>
            <td class="px-4 py-3">
              <span :class="rule.enabled ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300' : 'bg-gray-100 text-gray-500 dark:bg-neutral-600 dark:text-neutral-400'"
                class="ui-badge text-xs rounded px-2 py-1">
                {{ rule.enabled ? 'active' : 'disabled' }}
              </span>
            </td>
            <td class="px-4 py-3">
              <div class="flex gap-2 justify-end">
                <button @click="$emit('toggle-forwarding', rule)"
                  class="text-xs text-gray-500 dark:text-neutral-400 hover:text-blue-600"
                  style="padding:4px 8px; border:1px solid var(--light-control-border, #d1d5db); border-radius:6px;">
                  {{ rule.enabled ? 'Disable' : 'Enable' }}
                </button>
                <button @click="$emit('edit-forwarding', rule)"
                  class="text-xs text-gray-500 dark:text-neutral-400 hover:text-blue-600"
                  style="padding:4px 8px; border:1px solid var(--light-control-border, #d1d5db); border-radius:6px;">
                  Edit
                </button>
                <button @click="$emit('delete-forwarding', rule)"
                  class="button-danger text-xs"
                  style="padding:4px 8px; border:1px solid #fca5a5; border-radius:6px;">
                  Delete
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

  </div><!-- /portforward tab -->

  <!-- ── Add/Edit DNAT Rule Modal ────────────────────────────────── -->
  <div v-if="showDnatModal"
    class="modal-overlay"
   >
    <div class="bg-white dark:bg-neutral-700 modal-panel modal-panel-480 form-settings-modal">

      <div class="modal-header flex items-center justify-between gap-3">
        <h3 class="text-lg font-semibold dark:text-neutral-100">
          {{ dnatEditMode ? 'Edit Rule' : 'Add Port Forwarding Rule' }}
        </h3>
        <button @click="showDnatModal = false" class="text-gray-400 hover:text-gray-600 dark:hover:text-neutral-200 text-xl leading-none">&times;</button>
      </div>

      <div class="modal-body" style="display:flex; flex-direction:column; gap:16px;">

        <!-- Name -->
        <div>
          <label class="block text-sm font-medium dark:text-neutral-300 mb-1">Name</label>
          <input v-model="dnatForm.name" type="text" placeholder="e.g. WireGuard RU→NL"
            class="w-full border border-gray-300 dark:border-neutral-500 rounded-lg text-sm dark:bg-neutral-600 dark:text-neutral-100"
            style="padding:8px 12px;">
        </div>

        <!-- Protocol -->
        <div>
          <label class="block text-sm font-medium dark:text-neutral-300 mb-1">Protocol</label>
          <select v-content-select v-model="dnatForm.protocol"
            class="w-full border border-gray-300 dark:border-neutral-500 rounded-lg text-sm dark:bg-neutral-600 dark:text-neutral-100"
            style="padding:8px 12px;">
            <option value="udp">UDP</option>
            <option value="tcp">TCP</option>
            <option value="both">Both (TCP + UDP)</option>
          </select>
        </div>

        <!-- Inbound Interface -->
        <div>
          <label class="block text-sm font-medium dark:text-neutral-300 mb-1">
            Inbound Interface
            <span class="text-gray-400 dark:text-neutral-500 font-normal">(optional — any if empty)</span>
          </label>
          <select v-content-select v-model="dnatForm.inInterface"
            class="w-full border border-gray-300 dark:border-neutral-500 rounded-lg text-sm dark:bg-neutral-600 dark:text-neutral-100"
            style="padding:8px 12px;">
            <option value="">— any interface —</option>
            <option v-for="iface in natInterfaces" :key="iface.name" :value="iface.name">{{ iface.label || iface.name }}</option>
          </select>
        </div>

        <!-- In Port -->
        <div>
          <label class="block text-sm font-medium dark:text-neutral-300 mb-1">Incoming Port (on this server)</label>
          <input v-model="dnatForm.inPort" type="number" min="1" max="65535" placeholder="51820"
            class="w-full border border-gray-300 dark:border-neutral-500 rounded-lg text-sm dark:bg-neutral-600 dark:text-neutral-100"
            style="padding:8px 12px;">
          <div v-if="dnatForm.inPort && !portInPool(dnatForm.inPort)"
            style="margin-top:6px; padding:8px 10px; background:#fef9c3; border:1px solid #fde047; border-radius:6px; font-size:12px; color:#854d0e;">
            ⚠️ Port {{ dnatForm.inPort }} is outside your port pool
            <strong>({{ portPool || '?' }})</strong>.
            In bridge network mode Docker won't forward this port to the container —
            the rule will be created but traffic may never arrive.
            In host mode this warning can be ignored.
          </div>
        </div>

        <!-- Dest IP / FQDN -->
        <div>
          <label class="block text-sm font-medium dark:text-neutral-300 mb-1">Destination (IP or FQDN)</label>
          <input v-model="dnatForm.dest" type="text" placeholder="185.x.x.x or server.example.com"
            class="w-full border border-gray-300 dark:border-neutral-500 rounded-lg text-sm dark:bg-neutral-600 dark:text-neutral-100"
            style="padding:8px 12px;">
          <p class="text-xs text-gray-400 dark:text-neutral-500 mt-1">FQDN is resolved on save and re-checked every 5 minutes.</p>
        </div>

        <!-- Dest Port -->
        <div>
          <label class="block text-sm font-medium dark:text-neutral-300 mb-1">
            Destination Port
            <span class="text-gray-400 dark:text-neutral-500 font-normal">(leave empty = same as incoming)</span>
          </label>
          <input v-model="dnatForm.destPort" type="number" min="1" max="65535" placeholder="same as incoming"
            class="w-full border border-gray-300 dark:border-neutral-500 rounded-lg text-sm dark:bg-neutral-600 dark:text-neutral-100"
            style="padding:8px 12px;">
        </div>

        <!-- Source NAT -->
        <div class="dnat-source-nat">
          <label style="display:flex; align-items:flex-start; gap:10px; cursor:pointer;">
            <input type="checkbox" v-model="dnatForm.masquerade" style="margin-top:2px; flex-shrink:0;">
            <span>
              <span class="text-sm font-medium dark:text-neutral-200">Source NAT (Masquerade)</span>
              <span class="block text-xs text-gray-500 dark:text-neutral-400" style="margin-top:2px;">
                Rewrites the source IP to this server's address so the destination replies back here.
                <strong>Enable</strong> when forwarding to a public internet server (e.g. RU→NL cascading).
                <strong>Disable</strong> only if the destination already routes replies through this server
                (e.g. hub-and-spoke WireGuard topology).
              </span>
            </span>
          </label>
        </div>

        <!-- Comment -->
        <div>
          <label class="block text-sm font-medium dark:text-neutral-300 mb-1">Comment <span class="text-gray-400 dark:text-neutral-500 font-normal">(optional)</span></label>
          <input v-model="dnatForm.comment" type="text" placeholder=""
            class="w-full border border-gray-300 dark:border-neutral-500 rounded-lg text-sm dark:bg-neutral-600 dark:text-neutral-100"
            style="padding:8px 12px;">
        </div>

      </div><!-- /modal-body -->

      <div class="modal-footer-compact">
        <button @click="showDnatModal = false"
          class="text-sm text-gray-500 dark:text-neutral-400 modal-action modal-action-cancel"
          style="padding:8px 16px;">Cancel</button>
        <button @click="$emit('save-forwarding')"
          class="bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg"
          style="padding:8px 16px;" :class="{ 'modal-action': dnatEditMode, 'modal-action-save': dnatEditMode }">
          {{ dnatEditMode ? 'Save' : 'Create' }}
        </button>
      </div>

    </div>
  </div><!-- /dnat modal -->

</div><!-- /nat page -->

<!-- ── Add NAT Rule Modal ──────────────────────────────────────── -->
<div v-if="showNatRuleCreate"
  class="modal-overlay"
 >

  <div class="bg-white dark:bg-neutral-700 modal-panel modal-panel-500">
    <!-- Header -->
    <div class="modal-header dark:border-neutral-600">
      <h2 class="text-xl font-medium dark:text-neutral-200">Add NAT Rule</h2>
    </div>

    <!-- Body -->
    <div class="modal-body">

      <!-- Name -->
      <div>
        <label class="text-sm font-medium dark:text-neutral-300">Rule Name *</label>
        <input v-model="natRuleCreate.name" type="text" placeholder="e.g. VPN clients → internet"
          class="w-full mt-1 border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm" />
      </div>

      <!-- Source -->
      <div>
        <label class="text-sm font-medium dark:text-neutral-300">Source</label>
        <div style="display:flex; flex-direction:column; gap:6px; margin-top:6px;">
          <label class="flex items-center gap-2 text-sm dark:text-neutral-300 cursor-pointer">
            <input type="radio" v-model="natRuleCreate.sourceType" value="any" />
            Any (0.0.0.0/0)
          </label>
          <label class="flex items-center gap-2 text-sm dark:text-neutral-300 cursor-pointer">
            <input type="radio" v-model="natRuleCreate.sourceType" value="subnet" />
            Subnet (CIDR)
            <input v-if="natRuleCreate.sourceType === 'subnet'"
              v-model="natRuleCreate.sourceValue"
              type="text" placeholder="e.g. 10.8.0.0/24"
              class="border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-2 py-1 text-sm"
              style="width:160px;" />
          </label>
          <label class="flex items-center gap-2 text-sm dark:text-neutral-300 cursor-pointer">
            <input type="radio" v-model="natRuleCreate.sourceType" value="ip" />
            Single IP
            <input v-if="natRuleCreate.sourceType === 'ip'"
              v-model="natRuleCreate.sourceValue"
              type="text" placeholder="e.g. 10.8.0.5"
              class="border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-2 py-1 text-sm"
              style="width:160px;" />
          </label>
          <label class="flex items-center gap-2 text-sm dark:text-neutral-300 cursor-pointer">
            <input type="radio" v-model="natRuleCreate.sourceType" value="alias" />
            Alias
            <select v-content-select v-if="natRuleCreate.sourceType === 'alias'"
              v-model="natRuleCreate.sourceAliasId"
              class="border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-2 py-1 text-sm"
              style="min-width:160px;">
              <option value="">— select alias —</option>
              <option v-for="a in ipAliases" :key="a.id" :value="a.id">{{ a.name }}</option>
            </select>
          </label>
        </div>
      </div>

      <!-- Outbound Interface -->
      <div>
        <label class="text-sm font-medium dark:text-neutral-300">Outbound Interface *</label>
        <select v-content-select v-model="natRuleCreate.outInterface"
          class="w-full mt-1 border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm">
          <option v-for="iface in natInterfaces" :key="iface.name" :value="iface.name">
            {{ iface.label || iface.name }}
          </option>
        </select>
      </div>

      <!-- NAT Type -->
      <div>
        <label class="text-sm font-medium dark:text-neutral-300">NAT Type *</label>
        <div style="display:flex; flex-direction:column; gap:8px; margin-top:6px;">
          <label class="flex items-center gap-2 text-sm dark:text-neutral-300 cursor-pointer">
            <input type="radio" v-model="natRuleCreate.type" value="MASQUERADE" />
            <div>
              <span class="font-medium">MASQUERADE</span>
              <span class="text-gray-400 dark:text-neutral-500 text-xs ml-2">— auto IP of outbound interface</span>
            </div>
          </label>
          <label class="flex items-center gap-2 text-sm dark:text-neutral-300 cursor-pointer">
            <input type="radio" v-model="natRuleCreate.type" value="SNAT" />
            <div class="flex items-center gap-2">
              <span class="font-medium">SNAT</span>
              <span class="text-gray-400 dark:text-neutral-500 text-xs">→ to IP:</span>
              <input v-if="natRuleCreate.type === 'SNAT'"
                v-model="natRuleCreate.toSource"
                type="text" placeholder="e.g. 1.2.3.4"
                class="border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-2 py-1 text-sm"
                style="width:140px;" />
            </div>
          </label>
        </div>
      </div>

      <!-- Comment -->
      <div>
        <label class="text-sm font-medium dark:text-neutral-300">Comment <span class="text-gray-400 font-normal">(optional)</span></label>
        <input v-model="natRuleCreate.comment" type="text" placeholder="Optional description"
          class="w-full mt-1 border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm" />
      </div>

    </div><!-- /body -->

    <!-- Footer -->
    <div class="modal-footer-compact dark:border-neutral-600">
      <button @click="showNatRuleCreate = false"
        class="px-4 py-2 rounded text-sm border border-gray-300 dark:border-neutral-500 dark:text-neutral-300 modal-action modal-action-cancel">
        Cancel
      </button>
      <button @click="$emit('create-outbound')"
        class="px-4 py-2 bg-green-600 text-white rounded text-sm font-medium">
        Create Rule
      </button>
    </div>
  </div>
</div><!-- /Add NAT Rule Modal -->

<!-- ── Edit NAT Rule Modal ─────────────────────────────────────── -->
<div v-if="showNatRuleEdit"
  class="modal-overlay"
 >

  <div class="bg-white dark:bg-neutral-700 modal-panel modal-panel-500">
    <!-- Header -->
    <div class="modal-header dark:border-neutral-600">
      <h2 class="text-xl font-medium dark:text-neutral-200">Edit NAT Rule</h2>
    </div>

    <!-- Body -->
    <div class="modal-body">

      <!-- Name -->
      <div>
        <label class="text-sm font-medium dark:text-neutral-300">Rule Name *</label>
        <input v-model="natRuleEdit.name" type="text"
          class="w-full mt-1 border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm" />
      </div>

      <!-- Source -->
      <div>
        <label class="text-sm font-medium dark:text-neutral-300">Source</label>
        <div style="display:flex; flex-direction:column; gap:6px; margin-top:6px;">
          <label class="flex items-center gap-2 text-sm dark:text-neutral-300 cursor-pointer">
            <input type="radio" v-model="natRuleEdit.sourceType" value="any" />
            Any (0.0.0.0/0)
          </label>
          <label class="flex items-center gap-2 text-sm dark:text-neutral-300 cursor-pointer">
            <input type="radio" v-model="natRuleEdit.sourceType" value="subnet" />
            Subnet (CIDR)
            <input v-if="natRuleEdit.sourceType === 'subnet'"
              v-model="natRuleEdit.sourceValue"
              type="text" placeholder="e.g. 10.8.0.0/24"
              class="border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-2 py-1 text-sm"
              style="width:160px;" />
          </label>
          <label class="flex items-center gap-2 text-sm dark:text-neutral-300 cursor-pointer">
            <input type="radio" v-model="natRuleEdit.sourceType" value="ip" />
            Single IP
            <input v-if="natRuleEdit.sourceType === 'ip'"
              v-model="natRuleEdit.sourceValue"
              type="text" placeholder="e.g. 10.8.0.5"
              class="border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-2 py-1 text-sm"
              style="width:160px;" />
          </label>
          <label class="flex items-center gap-2 text-sm dark:text-neutral-300 cursor-pointer">
            <input type="radio" v-model="natRuleEdit.sourceType" value="alias" />
            Alias
            <select v-content-select v-if="natRuleEdit.sourceType === 'alias'"
              v-model="natRuleEdit.sourceAliasId"
              class="border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-2 py-1 text-sm"
              style="min-width:160px;">
              <option value="">— select alias —</option>
              <option v-for="a in ipAliases" :key="a.id" :value="a.id">{{ a.name }}</option>
            </select>
          </label>
        </div>
      </div>

      <!-- Outbound Interface -->
      <div>
        <label class="text-sm font-medium dark:text-neutral-300">Outbound Interface *</label>
        <select v-content-select v-model="natRuleEdit.outInterface"
          class="w-full mt-1 border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm">
          <option v-for="iface in natInterfaces" :key="iface.name" :value="iface.name">
            {{ iface.label || iface.name }}
          </option>
        </select>
      </div>

      <!-- NAT Type -->
      <div>
        <label class="text-sm font-medium dark:text-neutral-300">NAT Type *</label>
        <div style="display:flex; flex-direction:column; gap:8px; margin-top:6px;">
          <label class="flex items-center gap-2 text-sm dark:text-neutral-300 cursor-pointer">
            <input type="radio" v-model="natRuleEdit.type" value="MASQUERADE" />
            <div>
              <span class="font-medium">MASQUERADE</span>
              <span class="text-gray-400 dark:text-neutral-500 text-xs ml-2">— auto IP of outbound interface</span>
            </div>
          </label>
          <label class="flex items-center gap-2 text-sm dark:text-neutral-300 cursor-pointer">
            <input type="radio" v-model="natRuleEdit.type" value="SNAT" />
            <div class="flex items-center gap-2">
              <span class="font-medium">SNAT</span>
              <span class="text-gray-400 dark:text-neutral-500 text-xs">→ to IP:</span>
              <input v-if="natRuleEdit.type === 'SNAT'"
                v-model="natRuleEdit.toSource"
                type="text" placeholder="e.g. 1.2.3.4"
                class="border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-2 py-1 text-sm"
                style="width:140px;" />
            </div>
          </label>
        </div>
      </div>

      <!-- Comment -->
      <div>
        <label class="text-sm font-medium dark:text-neutral-300">Comment <span class="text-gray-400 font-normal">(optional)</span></label>
        <input v-model="natRuleEdit.comment" type="text"
          class="w-full mt-1 border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm" />
      </div>

    </div><!-- /body -->

    <!-- Footer -->
    <div class="modal-footer-compact dark:border-neutral-600">
      <button @click="showNatRuleEdit = false"
        class="px-4 py-2 rounded text-sm border border-gray-300 dark:border-neutral-500 dark:text-neutral-300 modal-action modal-action-cancel">
        Cancel
      </button>
      <button @click="$emit('save-outbound')"
        class="px-4 py-2 bg-blue-600 text-white rounded text-sm font-medium modal-action modal-action-save">
        Save Changes
      </button>
    </div>
  </div>
</div><!-- /Edit NAT Rule Modal -->

<!-- ============================================================== -->
<!-- ============================================================== -->
</template>
