<script setup>
import { computed } from 'vue';
import { contentSelectDirective } from '../../../www/js/select-width.js';

defineOptions({ compatConfig: { MODE: 3 } });
const props = defineProps({
  widgetId: { type: String, required: true },
  interfaces: Array,
  interfaceFilter: String,
  sort: String,
  filteredPeers: Function,
  clientGroups: Array,
  formatBytes: Function,
  formatTime: Function,
  publicIp: Function,
});
const emit = defineEmits(['update:interface-filter', 'update:sort']);
const vContentSelect = {
  mounted: contentSelectDirective.inserted,
  updated: contentSelectDirective.componentUpdated,
  unmounted: contentSelectDirective.unbind,
};

const peers = computed(() => props.filteredPeers(props.widgetId));
const groupNames = computed(() => new Map(props.clientGroups.map(group => [group.id, group.name])));
const expiryFormat = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
const selectedInterface = computed({
  get: () => props.interfaceFilter,
  set: value => emit('update:interface-filter', value),
});
const selectedSort = computed({
  get: () => props.sort,
  set: value => emit('update:sort', value),
});

function expiryBadgeClass(date) {
  const remaining = new Date(date).getTime() - Date.now();
  if (remaining < 0) return 'peer-badge-expired';
  if (remaining < 7 * 24 * 60 * 60 * 1000) return 'peer-badge-expiring';
  return 'peer-badge-neutral';
}

function formatExpiry(date) {
  const time = new Date(date).getTime();
  return Number.isFinite(time) ? expiryFormat.format(time).replace(/\//g, '-') : 'Invalid date';
}

function isRecent(date) {
  return date && Date.now() - new Date(date).getTime() < 10 * 60 * 1000;
}
</script>

<template>
  <div class="dash-peers-panel">
    <div class="dash-peers-toolbar">
      <select v-content-select v-model="selectedInterface" class="dash-peers-select" aria-label="Filter peers">
        <option value="">All peers</option>
        <option value="__clients__">All clients</option>
        <option value="__s2s__">All S2S</option>
        <option v-for="iface in interfaces" :key="iface.id" :value="iface.id">{{ iface.name }}</option>
      </select>
      <select v-content-select v-model="selectedSort" class="dash-peers-select" aria-label="Sort peers">
        <option value="name">Sort: Name</option>
        <option value="traffic">Sort: Traffic</option>
        <option value="seen">Sort: Last seen</option>
      </select>
    </div>

    <div class="peer-list">
      <div v-if="!peers.length" class="peer-empty text-sm text-gray-400 dark:text-neutral-500">No peers</div>
      <div v-for="peer in peers" :key="peer.id" class="peer-row" :class="{ 'peer-disabled': !peer.enabled }">
        <span class="peer-status" :class="{ 'peer-recent': isRecent(peer.latestHandshakeAt) }"></span>
        <div class="peer-details">
          <div class="peer-name text-gray-700 dark:text-neutral-200">
            {{ peer.name }}
            <span class="ui-badge peer-badge peer-badge-neutral">{{ peer.interfaceName }}</span>
            <span v-if="peer.peerType === 'interconnect'" class="ui-badge peer-badge peer-badge-s2s">S2S</span>
            <span v-else-if="groupNames.get(peer.groupId)" class="ui-badge peer-badge peer-badge-group"
              :title="'Group: ' + groupNames.get(peer.groupId)">{{ groupNames.get(peer.groupId) }}</span>
            <span class="peer-handshake"
              :title="peer.latestHandshakeAt ? 'Last handshake: ' + new Date(peer.latestHandshakeAt).toLocaleString('en-GB') : 'Never connected'">
              🤝{{ peer.latestHandshakeAt ? formatTime(peer.latestHandshakeAt) : 'Never' }}
            </span>
            <span v-if="peer.expiredAt" class="ui-badge peer-badge" :class="expiryBadgeClass(peer.expiredAt)"
              :title="'Expires: ' + formatExpiry(peer.expiredAt)">
              ⏰{{ formatExpiry(peer.expiredAt) }}
            </span>
          </div>
          <div class="peer-address">
            {{ peer.address || peer.allowedIPs }}
            <span v-if="peer.runtimeEndpoint">· {{ peer.peerType === 'interconnect' ? peer.runtimeEndpoint : publicIp(peer.runtimeEndpoint) }}</span>
          </div>
        </div>
        <div v-if="peer.totalTx || peer.totalRx" class="peer-traffic">
          <div class="peer-download">↓ {{ formatBytes(peer.totalTx || 0) }}</div>
          <div class="peer-upload">↑ {{ formatBytes(peer.totalRx || 0) }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.dash-peers-panel { display: flex; flex-direction: column; height: 100%; margin: -12px -16px; }
.dash-peers-toolbar { flex-shrink: 0; border-bottom: 1px solid var(--dashboard-info-divider); }
#app .dash-peers-toolbar select.dash-peers-select {
  font-size: 0.72rem;
  border: 1px solid var(--light-divider, #e5e7eb);
  border-radius: 5px;
  padding: 3px 6px;
  color: #374151;
  background: #fff;
  cursor: pointer;
}
.dark #app .dash-peers-toolbar select.dash-peers-select { border-color: #525252; color: #d4d4d4; background: #404040; }
.peer-list { flex: 1; overflow-y: auto; padding: 0 12px; }
.peer-empty { padding: 16px 0; text-align: center; }
.peer-row { display: flex; align-items: center; gap: 6px; padding: 5px 0; border-bottom: 1px solid var(--dashboard-info-divider); }
.peer-disabled { opacity: 0.55; }
.peer-status { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; background: #9ca3af; }
.peer-recent { background: #22c55e; }
.peer-details { flex: 1; min-width: 0; }
.peer-name, .peer-address { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.peer-name { font-weight: 500; font-size: 0.75rem; }
.peer-address, .peer-traffic { font: 0.65rem monospace; }
.peer-address { color: #9ca3af; }
.peer-address span { margin-left: 4px; }
.peer-badge { font-size: 0.6rem; padding: 1px 4px; border-radius: 3px; margin-left: 2px; font-weight: 600; }
.peer-badge-neutral { background: var(--badge-neutral-bg); color: var(--badge-neutral-text); }
.peer-badge-s2s { background: var(--badge-blue-bg); color: var(--badge-blue-text); }
.peer-badge-group { background: var(--badge-green-bg); color: var(--badge-green-text); }
.peer-badge-expired { background: var(--badge-red-bg); color: var(--badge-red-text); }
.peer-badge-expiring { background: var(--badge-orange-bg); color: var(--badge-orange-text); }
.peer-handshake { font-size: 0.6rem; font-weight: 400; margin-left: 4px; opacity: 0.7; }
.peer-traffic { flex-shrink: 0; text-align: right; line-height: 1.5; font-variant-numeric: tabular-nums; }
.peer-download { color: #ef4444; }
.peer-upload { color: #22c55e; }
</style>
