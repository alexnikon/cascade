<script setup>
import { computed } from 'vue';

const props = defineProps({
  interfaces: Array,
  peers: Array,
  loading: Boolean,
  loaded: Boolean,
  error: String,
  formatBytes: Function,
  protocolLabel: Function,
});

const totals = computed(() => {
  const byInterface = new Map();
  for (const peer of props.peers) {
    let counters = byInterface.get(peer.interfaceId);
    if (!counters) {
      counters = { rx: 0, tx: 0 };
      byInterface.set(peer.interfaceId, counters);
    }
    counters.rx += peer.totalRx || 0;
    counters.tx += peer.totalTx || 0;
  }
  return byInterface;
});

defineOptions({ compatConfig: { MODE: 3 } });
</script>

<template>
  <div v-if="loading && !loaded" class="text-sm text-gray-400 dark:text-neutral-500">Loading…</div>
  <div v-else-if="error && !loaded" class="text-sm text-red-600 dark:text-red-400">Unable to load interfaces.</div>
  <div v-else-if="loaded && interfaces.length === 0" class="text-sm text-gray-400 dark:text-neutral-500">No interfaces</div>
  <template v-else>
    <div v-for="iface in interfaces" :key="iface.id"
      style="padding:5px 0; border-bottom:1px solid var(--dashboard-info-divider);">

      <div style="display:flex; align-items:center; gap:6px; font-size:0.72rem;">
        <span :title="iface.enabled ? 'Up' : 'Down'"
          style="width:10px; height:10px; border-radius:50%; flex-shrink:0; display:inline-block;"
          :style="{ background: iface.enabled ? '#22c55e' : '#ef4444' }"></span>

        <span style="font-weight:600; white-space:nowrap; flex-shrink:0;"
          class="text-gray-700 dark:text-neutral-200">{{ iface.name }}</span>

        <span style="font-family:monospace; color:#9ca3af; white-space:nowrap; flex-shrink:0; font-size:0.65rem;">{{ iface.id }}:{{ iface.listenPort }}</span>

        <span class="ui-badge" v-if="iface.disableRoutes"
          style="font-size:0.6rem; font-weight:600; padding:1px 4px; background:var(--badge-blue-bg); color:var(--badge-blue-text); border-radius:3px; flex-shrink:0;">S2S</span>

        <span class="ui-badge" style="font-size:0.6rem; font-weight:600; padding:1px 4px; border-radius:3px; flex-shrink:0;"
          :style="iface.protocol === 'wireguard-1.0' || iface.protocol === 'wireguard'
            ? ('background:var(--badge-neutral-bg); color:var(--badge-neutral-text);')
            : ('background:var(--badge-indigo-bg); color:var(--badge-indigo-text);')">
          {{ protocolLabel(iface.protocol) }}
        </span>

      </div>

      <div style="display:flex; align-items:center; gap:8px; margin-top:2px; padding-left:16px; font-size:0.65rem; font-family:monospace; color:#9ca3af; flex-wrap:wrap;">
        <span>{{ iface.address }}</span>
        <span style="color:#ef4444;">↓{{ formatBytes(totals.get(iface.id)?.rx ?? 0) }}</span>
        <span style="color:#22c55e;">↑{{ formatBytes(totals.get(iface.id)?.tx ?? 0) }}</span>
        <span>{{ iface.peerCount||0 }} peers</span>
      </div>
    </div>
  </template>
</template>
