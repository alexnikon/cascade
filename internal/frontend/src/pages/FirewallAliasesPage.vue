<script setup>
import RowAction from '../components/RowAction.vue';
import AliasDialog from './firewall/AliasDialog.vue';

defineProps({
  aliases: { type: Array, required: true },
  aliasesLoading: Boolean,
  aliasDomainOpenId: String,
  aliasRefreshingId: String,
  aliasGeneratingId: String,
  aliasGenerateJobStatus: Object,
  aliasCreate: { type: Object, required: true },
  aliasEdit: { type: Object, required: true },
  hostAndNetworkAliases: { type: Array, required: true },
  portAliases: { type: Array, required: true },
  countries: { type: Array, required: true },
  theme: { type: String, required: true },
  domainStatusLabel: { type: Function, required: true },
  domainTime: { type: Function, required: true },
  hasAliasGenerationSource: { type: Function, required: true },
});
defineEmits([
  'toggle-details', 'edit-alias', 'delete-alias', 'refresh-domain',
  'create-alias', 'save-alias', 'generate-alias', 'upload-alias',
]);
const showAliasCreate = defineModel('showAliasCreate', { type: Boolean });
const showAliasEdit = defineModel('showAliasEdit', { type: Boolean });
</script>

<template>
<div style="display:flex; flex-direction:column; gap:24px;">

  <p class="text-sm text-gray-500 dark:text-neutral-400">Named groups of IP addresses, CIDR networks or DNS domains. Can be referenced in Policy Rules and Firewall Rules.</p>

  <!-- Loading -->
  <div v-if="aliasesLoading" class="text-gray-500 dark:text-neutral-400 text-sm">Loading...</div>

  <!-- Empty -->
  <div v-else-if="!aliases.length" class="text-gray-500 dark:text-neutral-400 text-sm" style="padding:24px 0;">
    No aliases yet. Create one to use in Policy Rules or Firewall Rules.
  </div>

  <!-- Table -->
  <div v-else class="content-panel bg-white dark:bg-neutral-700 rounded-lg overflow-hidden" style="border:1px solid var(--light-divider, #e5e7eb);">
    <table class="w-full text-sm">
      <thead>
        <tr class="bg-gray-50 dark:bg-neutral-600 text-gray-500 dark:text-neutral-400 text-xs uppercase">
          <th class="text-left font-medium tc">Name</th>
          <th class="text-left font-medium tc">Type</th>
          <th class="text-left font-medium tc">Entries</th>
          <th class="text-left font-medium tc">Description</th>
          <th class="text-left font-medium tc">Updated</th>
          <th class="tc"></th>
        </tr>
      </thead>
      <tbody>
        <template v-for="alias in aliases" :key="alias.id">
          <tr
            class="dark:border-neutral-600" style="border-top-width:1px;">
            <td class="dark:text-neutral-200 font-medium tc">
              {{ alias.name }}
              <span v-if="alias.type === 'client-group' && alias.name === 'default'" class="text-xs text-gray-400 dark:text-neutral-500 font-normal">(protected)</span>
            </td>
            <td class="tc">
              <span class="ui-badge inline-block whitespace-nowrap text-xs font-medium rounded-full px-2 py-1"
                :class="'alias-badge-' + alias.type">
                {{ alias.type }}
              </span>
            </td>
            <td class="text-gray-600 dark:text-neutral-400 font-mono text-xs tc">
              <span v-if="alias.type === 'ipset'">
                <span v-if="aliasGeneratingId === alias.id" class="text-blue-500">⟳ generating...</span>
                <span v-else-if="alias.entryCount > 0">{{ alias.entryCount }} prefixes</span>
                <span v-else class="text-gray-400 dark:text-neutral-500 italic">empty — upload or generate</span>
                <span v-if="alias.autoRefresh?.enabled" class="block font-sans">
                  <span v-if="alias.autoRefresh.nextAt">Next refresh {{ new Date(alias.autoRefresh.nextAt).toLocaleString() }}</span>
                  <span v-if="alias.autoRefresh.lastError" class="block text-red-500 break-words">{{ alias.autoRefresh.lastError }}</span>
                </span>
              </span>
              <span v-else-if="alias.type === 'group'">
                {{ (alias.memberIds || []).length }} members · {{ alias.entryCount }} entries total
              </span>
              <span v-else-if="alias.type === 'port-group'">
                {{ (alias.memberIds || []).length }} port aliases
              </span>
              <span v-else-if="alias.type === 'client-group'">{{ alias.entryCount }} peers</span>
              <span v-else-if="alias.type === 'domain'">
                {{ (alias.entries || []).length }} domains ·
                <span :class="domainStatusLabel(alias).tone === 'error' ? 'text-red-500' :
                              domainStatusLabel(alias).tone === 'ok'    ? 'text-green-600' : 'text-gray-400'">
                  {{ domainStatusLabel(alias).text }}
                </span>
                <button type="button" @click="$emit('toggle-details', alias)"
                  :aria-expanded="aliasDomainOpenId === alias.id"
                  class="alias-details-toggle flex min-h-6 cursor-pointer items-center gap-1 whitespace-nowrap text-xs text-gray-600 dark:text-neutral-400">
                  <span aria-hidden="true">{{ aliasDomainOpenId === alias.id ? '▾' : '▸' }}</span>
                  {{ aliasDomainOpenId === alias.id ? 'Hide' : 'Details' }}
                </button>
              </span>
              <span v-else>{{ (alias.entries || []).length }} entries</span>
            </td>
            <td class="text-gray-500 dark:text-neutral-400 text-xs tc">{{ alias.description || '—' }}</td>
            <td class="text-gray-400 dark:text-neutral-500 text-xs tc">
              {{ alias.lastUpdated ? new Date(alias.lastUpdated).toLocaleDateString() : '—' }}
            </td>
            <td class="tc">
              <div class="row-actions">
                <RowAction action="edit" label="Edit alias" @click="$emit('edit-alias', alias)" />
                <RowAction v-if="!(alias.type === 'client-group' && alias.name === 'default')" action="delete" label="Delete alias" @click="$emit('delete-alias', alias)" />
              </div>
            </td>
          </tr>
          <!-- Domain alias runtime details (in-memory resolver state) -->
          <tr v-if="alias.type === 'domain' && aliasDomainOpenId === alias.id"
            class="bg-gray-50 dark:bg-neutral-600">
            <td colspan="6" class="tc text-xs">
              <div style="display:flex; gap:24px; flex-wrap:wrap; align-items:flex-start;">
                <div class="dark:text-neutral-300">
                  <div class="text-gray-400 dark:text-neutral-500 uppercase" style="font-size:10px;">Resolved</div>
                  Exact: {{ (alias.domainStatus || {}).exactCount || 0 }} · Suffix: {{ (alias.domainStatus || {}).suffixCount || 0 }} ·
                  IPv4: <strong>{{ (alias.domainStatus || {}).ipv4Count || 0 }}</strong> ·
                  IPv6: <strong>{{ (alias.domainStatus || {}).ipv6Count || 0 }}</strong>
                </div>
                <div class="dark:text-neutral-300">
                  <div class="text-gray-400 dark:text-neutral-500 uppercase" style="font-size:10px;">Last update</div>
                  {{ domainTime((alias.domainStatus || {}).lastUpdate) }}
                </div>
                <div class="dark:text-neutral-300">
                  <div class="text-gray-400 dark:text-neutral-500 uppercase" style="font-size:10px;">Next update</div>
                  {{ domainTime((alias.domainStatus || {}).nextUpdate) }}
                </div>
                <div style="flex:1; min-width:180px;">
                  <div class="text-gray-400 dark:text-neutral-500 uppercase" style="font-size:10px;">Domains</div>
                  <span class="font-mono dark:text-neutral-300">{{ (alias.entries || []).join(', ') }}</span>
                </div>
                <button @click="$emit('refresh-domain', alias)"
                  :disabled="aliasRefreshingId === alias.id"
                  class="bg-blue-600 text-white rounded px-2 py-1 text-xs font-medium transition"
                  :style="aliasRefreshingId === alias.id ? 'opacity:0.6;cursor:not-allowed;' : ''">
                  {{ aliasRefreshingId === alias.id ? 'Refreshing…' : '⟳ Refresh now' }}
                </button>
              </div>
              <p class="text-xs text-gray-400 mt-1">Refresh updates exact names; suffixes are learned from client DNS queries.</p>
              <p v-if="(alias.domainStatus || {}).suffixCount && !Object.values((alias.domainStatus || {}).dnsProxy || {}).some(s => s.ready)" class="text-amber-600 text-xs mt-1">Enable Use Cascade DNS on a client interface and update the client configuration to learn suffixes.</p>
              <p v-for="(proxy, id) in ((alias.domainStatus || {}).dnsProxy || {})" :key="id" class="text-xs mt-1" :class="proxy.error ? 'text-red-500' : 'text-gray-400'">DNS {{ id }} · {{ proxy.address }} · {{ proxy.ready ? 'Ready' : proxy.error }}</p>
              <p v-if="(alias.domainStatus || {}).lastError" class="text-red-500 mt-1 font-mono">
                {{ alias.domainStatus.lastError }}
              </p>
            </td>
          </tr>
        </template>
      </tbody>
    </table>
  </div>
</div>
<alias-dialog v-if="showAliasCreate" :form="aliasCreate"
  :host-and-network-aliases="hostAndNetworkAliases" :port-aliases="portAliases"
  :countries="countries" :theme="theme" :has-generation-source="hasAliasGenerationSource"
  @cancel="showAliasCreate = false" @save="$emit('create-alias')" />
<alias-dialog v-if="showAliasEdit" :key="aliasEdit.id" edit-mode :form="aliasEdit"
  :host-and-network-aliases="hostAndNetworkAliases" :port-aliases="portAliases"
  :countries="countries" :theme="theme" :has-generation-source="hasAliasGenerationSource"
  :generating="aliasGeneratingId === aliasEdit.id" :generation-status="aliasGenerateJobStatus"
  @cancel="showAliasEdit = false" @save="$emit('save-alias')"
  @generate="$emit('generate-alias', aliasEdit)" @upload="$emit('upload-alias', aliasEdit.id, $event)" />
</template>
