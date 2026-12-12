<script setup>
defineOptions({ compatConfig: { MODE: 3 } });
defineProps([
  'aliasLabel', 'aliasTooltip', 'hideAliasTooltip',
]);
</script>

<template>
<div @mouseleave="hideAliasTooltip()"
  class="bg-white dark:bg-neutral-800 rounded-lg shadow-xl text-sm dark:text-neutral-200"
  style="position:fixed; z-index:9998; min-width:180px; max-width:320px; border:1px solid rgba(0,0,0,0.12); pointer-events:auto;"
  :style="{ left: aliasTooltip.x + 'px', top: aliasTooltip.y + 'px' }">
  <!-- Header -->
  <div class="font-semibold" style="padding:8px 12px 6px; border-bottom:1px solid rgba(0,0,0,0.08); display:flex; align-items:center; gap:6px;">
    <span class="ui-badge rounded text-xs" style="padding:1px 6px; background:var(--badge-purple-bg); color:var(--badge-purple-text); font-weight:700;">{{ aliasTooltip.alias.type }}</span>
    {{ aliasTooltip.alias.name }}
  </div>
  <!-- Entries -->
  <div style="padding:6px 12px 8px; max-height:200px; overflow-y:auto;">
    <!-- host / network / port -->
    <template v-if="aliasTooltip.alias.type !== 'ipset' && aliasTooltip.alias.type !== 'group' && aliasTooltip.alias.type !== 'port-group' && aliasTooltip.alias.type !== 'client-group'">
      <div v-if="!aliasTooltip.alias.entries || !aliasTooltip.alias.entries.length"
        class="text-gray-400 dark:text-neutral-500 text-xs italic">empty</div>
      <div v-for="e in aliasTooltip.alias.entries" :key="e"
        class="font-mono text-xs" style="padding:1px 0; color:#374151;">{{ e }}</div>
    </template>
    <!-- ipset / client-group -->
    <template v-else-if="aliasTooltip.alias.type === 'ipset' || aliasTooltip.alias.type === 'client-group'">
      <div v-if="aliasTooltip.ipsetLoading" class="text-xs text-gray-400 dark:text-neutral-500 italic">Loading…</div>
      <template v-else-if="aliasTooltip.ipsetEntries && aliasTooltip.ipsetEntries.length">
        <div v-for="e in aliasTooltip.ipsetEntries.slice(0, 20)" :key="e"
          class="font-mono text-xs" style="padding:1px 0; color:#374151;">{{ e }}</div>
        <div v-if="aliasTooltip.ipsetEntries.length > 20"
          class="text-xs text-gray-400 dark:text-neutral-500 italic" style="padding-top:4px;">
          … and {{ aliasTooltip.ipsetEntries.length - 20 }} more
        </div>
      </template>
      <div v-else class="text-xs text-gray-400 dark:text-neutral-500 italic">
        {{ aliasTooltip.alias.entryCount || 0 }} entries
        <span v-if="aliasTooltip.alias.generatorOpts">(generated)</span>
      </div>
    </template>
    <!-- group / port-group -->
    <template v-else>
      <div v-if="!aliasTooltip.alias.memberIds || !aliasTooltip.alias.memberIds.length"
        class="text-gray-400 dark:text-neutral-500 text-xs italic">no members</div>
      <div v-for="mid in aliasTooltip.alias.memberIds" :key="mid"
        class="text-xs" style="padding:1px 0;">
        {{ aliasLabel(mid) }}
      </div>
    </template>
  </div>
</div>
</template>
