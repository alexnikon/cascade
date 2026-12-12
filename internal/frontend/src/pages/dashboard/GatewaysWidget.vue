<script setup>
defineProps({
  gateways: Array,
  loading: Boolean,
  loaded: Boolean,
  error: String,
  statusColor: Function,
  statusLabel: Function,
});
const emit = defineEmits(['toggle']);

defineOptions({ compatConfig: { MODE: 3 } });
</script>

<template>
  <div v-if="loading && !loaded" class="text-sm text-gray-400 dark:text-neutral-500">Loading…</div>
  <div v-else-if="error && !loaded" class="text-sm text-red-600 dark:text-red-400">Unable to load gateways.</div>
  <div v-else-if="loaded && gateways.length === 0" class="text-sm text-gray-400 dark:text-neutral-500">No gateways</div>
  <div v-else class="dash-gateway-table">
    <div v-for="gw in gateways" :key="gw.id"
      class="dash-gateway-row text-sm">
      <button type="button" class="dashboard-status-toggle" @click="emit('toggle', gw)"
        :title="gw.adminDown ? 'Bring gateway up' : 'Set gateway Admin Down'"
        :aria-label="(gw.adminDown ? 'Bring up ' : 'Set Admin Down for ') + gw.name"
        :style="{
          background: statusColor(gw.status),
          outline: gw.adminDown && gw.realStatus ? '2px solid ' + statusColor(gw.realStatus) : 'none',
          outlineOffset: '1px'
        }"></button>
      <span class="font-medium dark:text-neutral-200 truncate" style="min-width:0;" :title="gw.name">{{ gw.name }}</span>
      <span class="text-xs font-mono" :style="{ color: statusColor(gw.status) }">{{ statusLabel(gw.status, gw) }}</span>
      <span class="dash-gateway-latency text-xs text-gray-400 dark:text-neutral-500 font-mono">{{ gw.latency != null ? gw.latency + 'ms' : '' }}</span>
    </div>
  </div>
</template>

<style scoped>
.dash-gateway-row { padding: 4px 0; border-bottom: 1px solid var(--dashboard-info-divider); }
</style>
