<script setup>
import { computed } from 'vue';

const props = defineProps({ natRules: Array, dnatRules: Array, aliases: Array });
const emit = defineEmits(['toggle-outbound', 'toggle-forward']);
const aliasNames = computed(() => new Map(props.aliases.map(alias => [alias.id, alias.name])));

defineOptions({ compatConfig: { MODE: 3 } });
</script>

<template>
  <div class="nat-widget">

    <div class="nat-section nat-outbound">
      <div class="nat-section-label">
        Outbound
        <span class="nat-count">
          ({{ natRules.filter(r => r.enabled).length }}/{{ natRules.length }})
        </span>
      </div>
      <div v-if="natRules.length === 0" class="nat-empty">No rules</div>
      <div v-for="rule in natRules" :key="rule.id"
        class="nat-row"
        :style="{ opacity: rule.enabled ? 1 : 0.5 }">
        <button type="button" class="dashboard-status-toggle" @click="emit('toggle-outbound', rule)"
          :title="rule.enabled ? 'Disable' : 'Enable'"
          :aria-label="(rule.enabled ? 'Disable' : 'Enable') + ' outbound NAT rule ' + (rule.name || rule.id)"
          :style="{ background: rule.enabled ? '#16a34a' : '#9ca3af' }"></button>
        <div class="nat-rule-info">
          <span class="nat-rule-name text-gray-700 dark:text-neutral-200">
            {{ rule.name || rule.outInterface }}
          </span>
          <span class="nat-route">
            <span v-if="rule.sourceAliasId">{{ aliasNames.get(rule.sourceAliasId) || rule.sourceAliasId }}</span>
            <span v-else-if="rule.source">{{ rule.source }}</span>
            <span v-else style="font-style:italic;">any</span>
            <span style="margin:0 4px; opacity:0.5;">→</span>
            <span>{{ rule.outInterface }}</span>
          </span>
        </div>
        <span class="ui-badge nat-badge"
          :style="rule.type === 'MASQUERADE'
            ? 'background:var(--badge-indigo-bg); color:var(--badge-indigo-text);'
            : 'background:var(--badge-orange-bg); color:var(--badge-orange-text);'">
          {{ rule.type }}
        </span>
        <span v-if="rule.auto" class="ui-badge nat-badge nat-badge-auto">auto</span>
      </div>
    </div>

    <div class="nat-divider"></div>

    <div class="nat-section nat-forward">
      <div class="nat-section-label">
        Port Forwarding
        <span class="nat-count">
          ({{ dnatRules.filter(r => r.enabled).length }}/{{ dnatRules.length }})
        </span>
      </div>
      <div v-if="dnatRules.length === 0" class="nat-empty">No rules</div>
      <div v-for="rule in dnatRules" :key="rule.id"
        class="nat-row"
        :style="{ opacity: rule.enabled ? 1 : 0.5 }">
        <button type="button" class="dashboard-status-toggle" @click="emit('toggle-forward', rule)"
          :title="rule.enabled ? 'Disable' : 'Enable'"
          :aria-label="(rule.enabled ? 'Disable' : 'Enable') + ' port forwarding rule ' + (rule.name || rule.id)"
          :style="{ background: rule.enabled ? '#16a34a' : '#9ca3af' }"></button>
        <div class="nat-rule-info">
          <span class="nat-rule-name text-gray-700 dark:text-neutral-200">
            {{ rule.name || (rule.inPort + ' → ' + rule.dest) }}
          </span>
        </div>
        <span class="ui-badge nat-badge nat-badge-protocol">
          {{ rule.protocol }}
        </span>
        <span class="nat-port">
          :{{ rule.inPort }}→{{ rule.dest }}{{ rule.destPort && rule.destPort !== rule.inPort ? ':' + rule.destPort : '' }}
        </span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.nat-widget { display: flex; flex-direction: column; height: 100%; margin: -12px -16px; }
.nat-section { padding: 6px 12px 4px; }
.nat-outbound { flex-shrink: 0; }
.nat-forward { flex: 1; overflow-y: auto; }
.nat-section-label { color: #9ca3af; font-size: 0.65rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; margin-bottom: 4px; }
.nat-count { font-weight: 400; margin-left: 4px; }
.nat-empty { color: #9ca3af; font-size: 0.72rem; padding: 4px 0; }
.nat-row { display: flex; align-items: center; gap: 6px; padding: 3px 0; border-bottom: 1px solid var(--dashboard-info-divider); font-size: 0.72rem; }
.nat-rule-info { flex: 1; min-width: 0; }
.nat-rule-name, .nat-route { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nat-rule-name { font-weight: 500; }
.nat-route, .nat-port { color: #9ca3af; font: 0.65rem monospace; }
.nat-port { flex-shrink: 0; white-space: nowrap; }
.nat-divider { height: 1px; background: var(--dashboard-info-divider); flex-shrink: 0; margin: 0 12px; }
.nat-badge { flex-shrink: 0; font-size: 0.6rem; font-weight: 600; padding: 1px 5px; border-radius: 3px; }
.nat-badge-auto { background: var(--badge-neutral-bg); color: var(--badge-neutral-text); }
.nat-badge-protocol { background: var(--badge-green-bg); color: var(--badge-green-text); text-transform: uppercase; }
</style>
