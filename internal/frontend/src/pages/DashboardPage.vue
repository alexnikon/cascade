<script setup>
import { markRaw, onBeforeUnmount, useTemplateRef, watch } from 'vue';
import { GridStack } from 'gridstack';
import 'gridstack/dist/gridstack.min.css';
import 'gridstack/dist/gridstack-extra.min.css';
import WidgetCard from './dashboard/WidgetCard.vue';
import ServerInfoWidget from './dashboard/ServerInfoWidget.vue';
import GatewaysWidget from './dashboard/GatewaysWidget.vue';
import PeersSummaryWidget from './dashboard/PeersSummaryWidget.vue';
import InterfacesWidget from './dashboard/InterfacesWidget.vue';
import TrafficWidget from './dashboard/TrafficWidget.vue';
import NatWidget from './dashboard/NatWidget.vue';
import PeersWidget from './dashboard/PeersWidget.vue';
import MonitoringWidget from './dashboard/MonitoringWidget.vue';
import ConfigureGraphsDialog from './dashboard/ConfigureGraphsDialog.vue';
import { contentSelectDirective } from '../../www/js/select-width.js';

defineOptions({ compatConfig: { MODE: 3 } });
const props = defineProps({
  widgets: { type: Array, required: true },
  state: String,
  revision: Number,
  label: Function,
  systemInfo: Object,
  gateways: Array,
  gatewaysLoading: Boolean,
  gatewaysLoaded: Boolean,
  gatewaysError: String,
  gatewayStatusColor: Function,
  gatewayStatusLabel: Function,
  peers: Array,
  interfaces: Array,
  interfacesLoading: Boolean,
  interfacesLoaded: Boolean,
  interfacesError: String,
  natRules: Array,
  dnatRules: Array,
  aliases: Array,
  formatBytes: Function,
  protocolLabel: Function,
  peerView: Function,
  peersViewDirty: Function,
  filteredPeers: Function,
  clientGroups: Array,
  formatPeerTime: Function,
  peerPublicIp: Function,
  metricsSnapshot: Object,
  chartPeriods: Object,
  chartHeight: Function,
  chartOptions: Function,
  chartSeries: Function,
  graphLabel: Function,
  configWidget: String,
  graphDraft: Array,
  graphColors: Object,
});
const graphTitle = defineModel('graphTitle', { type: String, required: true });
const emit = defineEmits([
  'mount-grid', 'destroy-grid', 'scale', 'remove', 'retry',
  'toggle-gateway', 'toggle-outbound', 'toggle-forward',
  'peers-view-action', 'peers-filter', 'peers-sort',
  'chart-period', 'open-graphs', 'close-graphs', 'save-graphs', 'toggle-graph', 'set-graph-color',
]);
const grid = useTemplateRef('grid');
const periods = ['5m', '1h', '6h', '24h', '7d', '30d'];
const vContentSelect = {
  mounted: contentSelectDirective.inserted,
  updated: contentSelectDirective.componentUpdated,
  unmounted: contentSelectDirective.unbind,
};

// GridStack retains DOM references and compares instances by identity.
function createGrid(options, element) {
  return markRaw(GridStack.init(options, element));
}

watch([grid, () => props.revision], ([element]) => {
  if (element) emit('mount-grid', element, createGrid);
}, { flush: 'post' });
onBeforeUnmount(() => {
  if (props.configWidget) emit('close-graphs');
  emit('destroy-grid');
});
</script>

<template>
  <div class="dashboard-page">
    <div class="dashboard-scroll">
      <div v-if="state === 'loading'" role="status" class="p-3 text-sm text-gray-500 dark:text-neutral-400">Loading…</div>
      <div v-else-if="state === 'ready'" class="dashboard-grid-surface">
        <div class="grid-stack" id="dashboard-grid" ref="grid">
          <div v-for="w in widgets" :key="w.id" class="grid-stack-item"
            :gs-id="w.id" :gs-x="w.x" :gs-y="w.y" :gs-w="w.w" :gs-h="w.h"
            gs-min-w="2" gs-min-h="2">
            <WidgetCard :widget="w" :label="label(w.type)"
              @scale="emit('scale', w.id, $event)" @remove="emit('remove', w.id)">
              <template #actions>
                <button v-if="w.type === 'peers'" type="button"
                  class="dash-peers-view-action" :class="{ 'is-dirty': peersViewDirty(w.id) }"
                  :title="peersViewDirty(w.id) ? 'Save filter and sort' : 'Reset filter and sort'"
                  @click.stop="emit('peers-view-action', w.id)">{{ peersViewDirty(w.id) ? 'Save' : 'Reset' }}</button>
                <template v-else-if="w.type === 'monitoring'">
                  <select v-content-select :value="chartPeriods[w.id] || '5m'" aria-label="Chart period"
                    class="dashboard-chart-period text-xs dark:text-neutral-300 rounded"
                    @change="emit('chart-period', w.id, $event.target.value)">
                    <option v-for="period in periods" :key="period" :value="period">{{ period }}</option>
                  </select>
                  <button type="button" class="dashboard-chart-config" title="Configure graphs"
                    aria-label="Configure graphs" @click="emit('open-graphs', w.id)">⚙</button>
                </template>
              </template>
              <ServerInfoWidget v-if="w.type === 'server-info'" :info="systemInfo" :format-bytes="formatBytes" />
              <GatewaysWidget v-else-if="w.type === 'gateways'" :gateways="gateways"
                :loading="gatewaysLoading" :loaded="gatewaysLoaded" :error="gatewaysError"
                :status-color="gatewayStatusColor" :status-label="gatewayStatusLabel"
                @toggle="emit('toggle-gateway', $event)" />
              <PeersSummaryWidget v-else-if="w.type === 'peers-summary'" :peers="peers" :interface-count="interfaces.length" />
              <InterfacesWidget v-else-if="w.type === 'interfaces'" :interfaces="interfaces" :peers="peers"
                :loading="interfacesLoading" :loaded="interfacesLoaded" :error="interfacesError"
                :format-bytes="formatBytes" :protocol-label="protocolLabel" />
              <TrafficWidget v-else-if="w.type === 'traffic'" :peers="peers" :format-bytes="formatBytes" />
              <NatWidget v-else-if="w.type === 'nat'" :nat-rules="natRules" :dnat-rules="dnatRules" :aliases="aliases"
                @toggle-outbound="emit('toggle-outbound', $event)" @toggle-forward="emit('toggle-forward', $event)" />
              <PeersWidget v-else-if="w.type === 'peers'" :widget-id="w.id" :interfaces="interfaces"
                :interface-filter="peerView(w.id).iface" :sort="peerView(w.id).sort" :filtered-peers="filteredPeers"
                :client-groups="clientGroups" :format-bytes="formatBytes" :format-time="formatPeerTime" :public-ip="peerPublicIp"
                @update:interface-filter="emit('peers-filter', w.id, $event)" @update:sort="emit('peers-sort', w.id, $event)" />
              <MonitoringWidget v-else-if="w.type === 'monitoring'" :widget="w" :height="chartHeight(w.id)"
                :history-disabled="metricsSnapshot?.historyEnabled === false && (chartPeriods[w.id] || '5m') !== '5m'"
                :graph-label="graphLabel" :chart-options="chartOptions" :chart-series="chartSeries" />
              <div v-else class="text-sm text-gray-400 dark:text-neutral-500">Unknown widget type: {{ w.type }}</div>
            </WidgetCard>
          </div>
        </div>
      </div>
      <div v-else role="alert" class="p-3 text-sm">
        Unable to load dashboard.
        <button type="button" class="underline" @click="emit('retry')">Retry</button>
      </div>
    </div>
    <ConfigureGraphsDialog v-if="configWidget" :key="configWidget" v-model:title="graphTitle"
      :graphs="graphDraft" :colors="graphColors" :snapshot="metricsSnapshot" :graph-label="graphLabel"
      @toggle="emit('toggle-graph', $event)" @set-color="(key, value) => emit('set-graph-color', key, value)"
      @close="emit('close-graphs')" @save="emit('save-graphs')" />
  </div>
</template>

<style>
.dashboard-page {
  --dashboard-info-divider: #f3f4f6;
  --dashboard-summary-surface: var(--light-inset, #f9fafb);
  --dashboard-summary-label: #6b7280;
}
.dark .dashboard-page {
  --dashboard-info-divider: #525252;
  --dashboard-summary-surface: #525252;
  --dashboard-summary-label: #d4d4d4;
}
.dashboard-status-toggle {
  width: 10px;
  height: 10px;
  border: 0;
  border-radius: 50%;
  padding: 0;
  flex-shrink: 0;
  cursor: pointer;
  transition: background 0.2s;
}
.dashboard-status-toggle:focus-visible {
  box-shadow: 0 0 0 3px var(--focus-ring, #60a5fa);
}
.dashboard-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
}
.dashboard-summary-tile {
  display: flex;
  flex: 1;
  flex-direction: column-reverse;
  gap: 4px;
  min-width: 80px;
  padding: 8px;
  border-radius: 8px;
  background: var(--dashboard-summary-surface);
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.dashboard-summary-tile dt { color: var(--dashboard-summary-label); font-size: 0.75rem; line-height: 1rem; }
.dashboard-summary-traffic .dashboard-summary-tile { min-width: 100px; }
.dashboard-chart-period { color: #374151; cursor: pointer; }
.dark .dashboard-chart-period { color: #d4d4d4; }
.dashboard-chart-config {
  padding: 0 3px;
  border: 0;
  background: none;
  color: inherit;
  font-size: 0.85rem;
  line-height: 1;
  opacity: 0.6;
  cursor: pointer;
}
</style>
