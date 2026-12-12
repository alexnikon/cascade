<script setup>
import { contentSelectDirective } from '../../www/js/select-width.js';
import StaticRouteDialog from './routing/StaticRouteDialog.vue';

defineOptions({ compatConfig: { MODE: 3 } });
defineProps({
  activeRoutingTab: { type: String, required: true },
  routingTables: { type: Array, required: true },
  kernelRoutes: { type: Array, required: true },
  kernelRoutesLoading: Boolean,
  kernelRoutesError: String,
  routeTestResult: Object,
  routeTestMatchedRule: Object,
  routeTestLoading: Boolean,
  routeTestError: String,
  routeGatewayLabel: { type: Function, required: true },
  routeNextHopLabel: { type: Function, required: true },
  staticRoutes: { type: Array, required: true },
  routeCreate: { type: Object, required: true },
  routeEdit: { type: Object, required: true },
  natInterfaces: { type: Array, required: true },
  gateways: { type: Array, required: true },
  gatewayGroups: { type: Array, required: true },
});
const emit = defineEmits([
  'test-route', 'load-kernel-routes', 'create-route', 'edit-route', 'save-route', 'toggle-route', 'delete-route',
]);
const routingTable = defineModel('routingTable', { type: String, required: true });
const routeTestSrc = defineModel('routeTestSrc', { type: String, required: true });
const routeTestIp = defineModel('routeTestIp', { type: String, required: true });
const showRouteCreate = defineModel('showRouteCreate', { type: Boolean });
const showRouteEdit = defineModel('showRouteEdit', { type: Boolean });

function selectRoutingTable(event) {
  routingTable.value = event.target.value;
  emit('load-kernel-routes');
}

const vContentSelect = {
  mounted: contentSelectDirective.inserted,
  updated: contentSelectDirective.componentUpdated,
  unmounted: contentSelectDirective.unbind,
};
</script>

<template>
<div class="routing-page">

  <!-- ── STATUS TAB ────────────────────────────────────────────── -->
  <div v-if="activeRoutingTab === 'status'" style="display:flex; flex-direction:column; gap:24px;">

    <!-- Route Lookup card -->
    <div class="content-panel bg-white dark:bg-neutral-800 rounded-lg shadow-sm" style="padding:20px 24px;">
      <h3 class="font-semibold dark:text-neutral-200 mb-2">Route Lookup</h3>
      <div class="flex gap-2 items-center" style="flex-wrap:wrap;">
        <div style="display:flex; flex-direction:column; gap:3px;">
          <label class="text-xs text-gray-500 dark:text-neutral-400">Source IP <span style="color:#9ca3af;">(optional)</span></label>
          <input v-model="routeTestSrc" type="text" placeholder="e.g. 192.168.1.5"
            @keyup.enter="$emit('test-route')"
            class="border border-gray-300 dark:bg-neutral-700 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm"
            style="width:180px;" />
        </div>
        <div style="display:flex; flex-direction:column; gap:3px; align-self:flex-end; padding-bottom:2px; color:#9ca3af; font-size:18px;">→</div>
        <div style="display:flex; flex-direction:column; gap:3px;">
          <label class="text-xs text-gray-500 dark:text-neutral-400">Destination IP</label>
          <input v-model="routeTestIp" type="text" placeholder="e.g. 8.8.8.8"
            @keyup.enter="$emit('test-route')"
            class="border border-gray-300 dark:bg-neutral-700 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm"
            style="width:180px;" />
        </div>
        <div style="display:flex; flex-direction:column; justify-content:flex-end; padding-top:18px;">
          <button @click="$emit('test-route')" :disabled="routeTestLoading"
            class="ui-standard-action bg-blue-600 text-white rounded text-sm font-medium transition">
            {{ routeTestLoading ? '...' : 'Test' }}
          </button>
        </div>
      </div>

      <!-- PBR trace result -->
      <!-- Rule matched with gateway (PBR) -->
      <div v-if="routeTestMatchedRule !== null && routeTestMatchedRule.fwmark && routeTestSrc" class="mt-3 text-sm rounded"
        style="padding:8px 12px; background:rgba(34,197,94,0.1); border:1px solid rgba(34,197,94,0.3);">
        <span style="color:#16a34a;">✓ PBR matched:</span>
        <span class="font-medium dark:text-neutral-200"> {{ routeTestMatchedRule.name }}</span>
        <span class="text-gray-500"> (fwmark={{ routeTestMatchedRule.fwmark }})</span>
      </div>
      <!-- Rule matched without gateway (local internet, mangle RETURN) -->
      <div v-if="routeTestMatchedRule !== null && !routeTestMatchedRule.fwmark && routeTestSrc" class="mt-3 text-sm rounded"
        style="padding:8px 12px; background:rgba(59,130,246,0.1); border:1px solid rgba(59,130,246,0.3);">
        <span style="color:#2563eb;">✓ Rule matched:</span>
        <span class="font-medium dark:text-neutral-200"> {{ routeTestMatchedRule.name }}</span>
        <span class="text-gray-500"> (default routing)</span>
      </div>
      <!-- No rule matched -->
      <div v-if="routeTestMatchedRule === null && routeTestSrc && (routeTestResult || routeTestError)" class="mt-3 text-sm rounded"
        style="padding:8px 12px; background:rgba(156,163,175,0.1); border:1px solid rgba(156,163,175,0.3); color:#6b7280;">
        ✗ No rule matched — default routing
      </div>

      <!-- Route result -->
      <div v-if="routeTestResult" class="mt-2 rounded" style="padding:10px 12px; background:rgba(59,130,246,0.06); border:1px solid rgba(59,130,246,0.15);">
        <div class="text-sm" style="display:flex; flex-direction:column; gap:4px;">
          <div><span class="text-gray-500" style="min-width:80px;display:inline-block;">gateway</span>
            <span class="font-mono font-medium">{{ routeGatewayLabel(routeTestResult.gateway) }}</span></div>
          <div><span class="text-gray-500" style="min-width:80px;display:inline-block;">dev</span>
            <span class="font-mono">{{ routeTestResult.dev || '—' }}</span></div>
        </div>
      </div>
      <div v-if="routeTestError" class="mt-2 text-sm text-red-600 dark:text-red-400">{{ routeTestError }}</div>
    </div>

    <!-- Kernel routing table -->
    <div class="content-panel bg-white dark:bg-neutral-800 rounded-lg shadow-sm" style="padding:20px 24px;">
      <!-- Table selector -->
      <div class="flex items-center gap-3 mb-4">
        <h3 class="font-semibold dark:text-neutral-200">Kernel Routes</h3>
        <select v-content-select :value="routingTable" @change="selectRoutingTable"
          class="border border-gray-300 dark:bg-neutral-700 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-1 text-sm">
          <option v-for="t in routingTables" :key="t.name" :value="t.name">
            {{ t.name }}{{ t.id !== null ? ' (' + t.id + ')' : '' }}
          </option>
        </select>
        <button @click="$emit('load-kernel-routes')"
          class="px-3 py-1 bg-gray-200 dark:bg-neutral-600 dark:text-neutral-200 rounded text-sm">↻</button>
      </div>

      <!-- Loading state -->
      <div v-if="kernelRoutesLoading" class="text-sm text-gray-400 dark:text-neutral-400" style="padding:16px 0;">
        Loading...
      </div>

      <!-- Error state -->
      <div v-if="!kernelRoutesLoading && kernelRoutesError" class="text-sm alert-error">
        ⚠️ Error: {{ kernelRoutesError }}
      </div>

      <!-- Empty state -->
      <div v-if="!kernelRoutesLoading && !kernelRoutesError && kernelRoutes.length === 0" class="text-sm text-gray-400 dark:text-neutral-500" style="padding:16px 0;">
        No routes found.
      </div>

      <!-- Routes table -->
      <div v-if="kernelRoutes.length > 0" class="kernel-routes-table-scroll">
        <table class="kernel-routes-table w-full text-sm text-left">
          <thead>
            <tr style="border-bottom:1px solid var(--list-separator);">
              <th scope="col" class="font-semibold text-gray-600 dark:text-neutral-400 text-xs tc-dense">Destination</th>
              <th scope="col" class="font-semibold text-gray-600 dark:text-neutral-400 text-xs tc-dense">Gateway</th>
              <th scope="col" class="font-semibold text-gray-600 dark:text-neutral-400 text-xs tc-dense">Interface</th>
              <th scope="col" class="font-semibold text-gray-600 dark:text-neutral-400 text-xs tc-dense">Protocol</th>
              <th scope="col" class="font-semibold text-gray-600 dark:text-neutral-400 text-xs tc-dense">Metric</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(r, idx) in kernelRoutes" :key="idx"
              style="border-bottom:1px solid var(--list-separator);">
              <td class="font-mono dark:text-neutral-200 tc-dense">{{ r.dst || 'default' }}</td>
              <td class="font-mono text-gray-600 dark:text-neutral-400 tc-dense">{{ r.gateway || '—' }}</td>
              <td class="font-mono text-gray-600 dark:text-neutral-400 tc-dense">{{ r.dev || '—' }}</td>
              <td class="tc-dense">
                <span class="ui-badge rounded-full text-xs font-medium"
                  style="padding:2px 8px; display:inline-block;"
                  :style="r.protocol === 'kernel' ? 'background:var(--badge-blue-bg); color:var(--badge-blue-text);' :
                          r.protocol === 'static' ? 'background:var(--badge-green-bg); color:var(--badge-green-text);' :
                          r.protocol === 'ospf'   ? 'background:var(--badge-orange-bg); color:var(--badge-orange-text);' :
                          r.protocol === 'bgp'    ? 'background:var(--badge-pink-bg); color:var(--badge-pink-text);' :
                                                    'background:var(--badge-neutral-bg); color:var(--badge-neutral-text);'">
                  {{ r.protocol || '—' }}
                </span>
              </td>
              <td class="text-gray-500 dark:text-neutral-500 tc-dense">{{ r.metric !== undefined ? r.metric : '—' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>

  <!-- ── STATIC TAB ─────────────────────────────────────────────── -->
  <div v-if="activeRoutingTab === 'static'" style="display:flex; flex-direction:column; gap:16px;">

    <!-- Header -->
    <div class="flex items-center justify-between">
      <h2 class="text-xl font-semibold dark:text-neutral-200">Static Routes</h2>

    </div>

    <!-- Empty state -->
    <div v-if="staticRoutes.length === 0"
      class="text-center text-gray-400 dark:text-neutral-500 rounded-lg bg-gray-50 dark:bg-neutral-800 empty-state">
      No static routes configured. Click <strong>+ Add Route</strong> to create one.
    </div>

    <!-- Routes list -->
    <div v-if="staticRoutes.length > 0"
      class="content-panel bg-white dark:bg-neutral-800 rounded-lg shadow-sm mobile-dense-list"
      style="overflow:hidden;">
      <div v-for="(route, idx) in staticRoutes" :key="route.id"
        class="flex items-center"
        :style="idx > 0 ? 'border-top:1px solid var(--list-separator);' : ''"
        style="padding:12px 16px; gap:12px;">

        <!-- Enable toggle -->
        <span @click="$emit('toggle-route', route.id, !route.enabled)"
          class="cursor-pointer shrink-0"
          :title="route.enabled ? 'Disable route' : 'Enable route'">
          <span v-if="route.enabled"
            style="display:inline-block;width:12px;height:12px;border-radius:50%;background:#22c55e;box-shadow:0 0 0 2px #bbf7d0;"></span>
          <span v-else
            style="display:inline-block;width:12px;height:12px;border-radius:50%;background:var(--light-control-border, #d1d5db);border:2px solid #9ca3af;"></span>
        </span>

        <!-- Description / Destination -->
        <div style="min-width:0; flex:1;">
          <div class="font-mono font-medium dark:text-neutral-200">{{ route.destination }}</div>
          <div v-if="route.description" class="text-xs text-gray-400 dark:text-neutral-500 truncate">{{ route.description }}</div>
        </div>

        <!-- Next-hop (gateway IP, gateway name, or group name) -->
        <span class="shrink-0" style="min-width:130px;">
          <!-- Gateway Group badge -->
          <span class="ui-badge" v-if="route.gatewayGroupId"
            style="display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:9999px;background:var(--badge-orange-bg);color:var(--badge-orange-text);font-size:12px;">
            <svg style="width:10px;height:10px;" fill="currentColor" viewBox="0 0 20 20">
              <path d="M13 6a3 3 0 11-6 0 3 3 0 016 0zM18 8a2 2 0 11-4 0 2 2 0 014 0zM14 15a4 4 0 00-8 0v1h8v-1zM6 8a2 2 0 11-4 0 2 2 0 014 0zM16 18v-1a5.972 5.972 0 00-.75-2.906A3.005 3.005 0 0119 15v1h-3zM4.75 14.094A5.973 5.973 0 004 17v1H1v-1a3 3 0 013.75-2.906z"/>
            </svg>
            {{ routeNextHopLabel(route) }}
          </span>
          <!-- Gateway badge -->
          <span class="ui-badge" v-else-if="route.gatewayId"
            style="display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:9999px;background:var(--badge-green-bg);color:var(--badge-green-text);font-size:12px;">
            <svg style="width:10px;height:10px;" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064" />
            </svg>
            {{ routeNextHopLabel(route) }}
          </span>
          <!-- Manual IP -->
          <span v-else class="font-mono text-sm text-gray-600 dark:text-neutral-400">
            {{ route.gateway || '—' }}
          </span>
        </span>

        <!-- Dev -->
        <span v-if="!route.gatewayId && !route.gatewayGroupId"
          class="font-mono text-sm text-gray-500 dark:text-neutral-500 shrink-0" style="min-width:60px;">
          {{ route.dev || '—' }}
        </span>
        <span v-else class="shrink-0" style="min-width:60px;"></span>

        <!-- Table -->
        <span class="ui-badge text-xs rounded-full shrink-0"
          style="padding:2px 8px; background:var(--badge-indigo-bg); color:var(--badge-indigo-text);">
          {{ route.table || 'main' }}
        </span>

        <!-- Edit button -->
        <button @click="$emit('edit-route', route)"
          class="route-edit-button shrink-0 text-gray-400 dark:text-neutral-500 rounded transition"
          style="background:none;border:none;cursor:pointer;padding:6px;"
          title="Edit route">
          <svg class="w-4 h-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
          </svg>
        </button>
        <!-- Delete button -->
        <button @click="$emit('delete-route', route.id)"
          class="button-danger icon-delete shrink-0 rounded transition"
          style="border:none; cursor:pointer; padding:6px;"
          title="Delete route">
          <svg class="w-4 h-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
          </svg>
        </button>
      </div>
    </div>
  </div>

  <!-- ── OSPF TAB ───────────────────────────────────────────────── -->
  <div v-if="activeRoutingTab === 'ospf'" class="text-center text-gray-500 dark:text-neutral-400" style="padding:60px 0;">
    <h2 class="text-2xl font-medium dark:text-neutral-200 mb-4">OSPF</h2>
    <p class="text-lg">Coming soon</p>
  </div>

</div>
<static-route-dialog v-if="showRouteCreate" :form="routeCreate" :interfaces="natInterfaces"
  :routing-tables="routingTables" :gateways="gateways" :gateway-groups="gatewayGroups"
  @cancel="showRouteCreate = false" @save="$emit('create-route')" />
<static-route-dialog v-if="showRouteEdit" edit-mode :form="routeEdit" :interfaces="natInterfaces"
  :routing-tables="routingTables" :gateways="gateways" :gateway-groups="gatewayGroups"
  @cancel="showRouteEdit = false" @save="$emit('save-route')" />
</template>

<style scoped>
.route-edit-button:hover {
  color: #2563eb;
}
</style>
