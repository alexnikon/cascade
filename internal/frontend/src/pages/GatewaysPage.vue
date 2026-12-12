<script setup>
import GatewayDialog from './gateways/GatewayDialog.vue';
import GatewayGroupDialog from './gateways/GatewayGroupDialog.vue';

defineOptions({ compatConfig: { MODE: 3 } });
defineProps({
  gateways: { type: Array, required: true },
  gatewayGroups: { type: Array, required: true },
  gatewaysLoaded: Boolean,
  gatewaysLoading: Boolean,
  gatewaysError: String,
  gatewayStatusColor: { type: Function, required: true },
  gatewayStatusLabel: { type: Function, required: true },
  gatewayNameById: { type: Function, required: true },
  gatewayStatusById: { type: Function, required: true },
  gatewayCreate: { type: Object, required: true },
  gatewayEdit: { type: Object, required: true },
  groupCreate: { type: Object, required: true },
  groupEdit: { type: Object, required: true },
  systemInterfaces: { type: Array, required: true },
  globalSettings: { type: Object, required: true },
  gatewayMutationInFlight: Boolean,
});
defineEmits([
  'toggle-gateway', 'edit-gateway', 'delete-gateway', 'create-gateway', 'save-gateway',
  'edit-group', 'delete-group', 'create-group', 'save-group', 'add-group-gateway', 'remove-group-gateway',
]);
const showGatewayCreate = defineModel('showGatewayCreate', { type: Boolean });
const showGatewayEdit = defineModel('showGatewayEdit', { type: Boolean });
const showGroupCreate = defineModel('showGroupCreate', { type: Boolean });
const showGroupEdit = defineModel('showGroupEdit', { type: Boolean });
</script>

<template>
<div class="gateways-page" style="display:flex; flex-direction:column; gap:32px;">

  <!-- ── Section 1: Gateways ────────────────────────────────────── -->
  <div>

    <div v-if="gatewaysLoading && !gatewaysLoaded"
      class="content-panel text-center text-gray-500 dark:text-neutral-400 rounded-lg bg-gray-50 dark:bg-neutral-800 empty-state">
      Loading gateways…
    </div>

    <div v-else-if="gatewaysError && !gatewaysLoaded"
      class="content-panel text-center text-red-600 dark:text-red-400 rounded-lg bg-gray-50 dark:bg-neutral-800 empty-state">
      Unable to load gateways. Please try again.
    </div>

    <!-- Empty state -->
    <div v-else-if="gatewaysLoaded && gateways.length === 0"
      class="content-panel text-center text-gray-400 dark:text-neutral-500 rounded-lg bg-gray-50 dark:bg-neutral-800 empty-state">
      No gateways configured yet. Create one to start monitoring.
    </div>

    <!-- Gateways table -->
    <div v-else-if="gatewaysLoaded && gateways.length > 0"
      class="content-panel bg-white dark:bg-neutral-800 rounded-lg shadow-sm gateway-list"
      style="overflow:hidden;">
      <div v-for="gw in gateways" :key="gw.id" class="gateway-row">

        <div class="gateway-row-header">
          <!-- Admin Down toggle button -->
          <button @click.stop="$emit('toggle-gateway', gw)"
            class="gateway-toggle shrink-0 rounded-full"
            style="width:14px; height:14px; display:inline-block; border:none; padding:0; cursor:pointer; transition: opacity 0.15s;"
            :style="{
              background: gatewayStatusColor(gw.status),
              opacity: gw.adminDown ? 0.85 : 1,
              outline: gw.adminDown && gw.realStatus ? '2px solid ' + gatewayStatusColor(gw.realStatus) : 'none',
              outlineOffset: '2px'
            }"
            :title="gw.adminDown ? 'Admin Down (probe: ' + gatewayStatusLabel(gw.realStatus || 'unknown') + ') — click to restore' : 'Click to set Admin Down'">
          </button>

          <!-- Name -->
          <div class="gateway-name">
            <span class="font-medium dark:text-neutral-200">{{gw.name}}</span>
            <span v-if="gw.description" class="gateway-description text-xs text-gray-400 dark:text-neutral-500">{{gw.description}}</span>
          </div>

          <!-- Actions -->
          <div class="gateway-actions">
            <!-- Edit -->
            <button @click="$emit('edit-gateway', gw)"
              class="rounded text-gray-400 dark:text-neutral-400 transition"
              style="background:transparent;"
              title="Edit gateway">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>
              </svg>
            </button>
            <!-- Delete -->
            <button @click="$emit('delete-gateway', gw)"
              class="button-danger icon-delete rounded transition"
              title="Delete gateway">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
              </svg>
            </button>
          </div>
        </div>

        <!-- Interface -->
        <span class="gateway-interface text-sm text-gray-500 dark:text-neutral-400">
          <span class="gateway-field-label">Interface</span>
          <span class="font-mono">{{gw.interface}}</span>
        </span>

        <!-- Gateway IP / Monitor IP -->
        <span class="gateway-addresses font-mono">
          <span class="gateway-field-label">Gateway IP</span>
          <span class="text-sm text-gray-600 dark:text-neutral-300">{{gw.gatewayIP}}</span>
          <span v-if="gw.monitorAddress" class="text-xs text-gray-400 dark:text-neutral-500">▸ {{gw.monitorAddress}}</span>
          <!-- IPv6 health, shown only when it is measured separately -->
          <span v-if="gw.ipv6Source === 'probe'" class="text-xs"
            :class="gw.ipv6Status === 'healthy' ? 'text-green-600 dark:text-green-400' : (gw.ipv6Status === 'down' ? 'text-red-500' : 'text-gray-400 dark:text-neutral-500')"
            :title="'IPv6 probe: ' + gw.ipv6Status">IPv6 {{gw.ipv6Status}}</span>
        </span>

        <!-- RTT -->
        <span class="gateway-latency text-sm"
          :class="gw.latency !== null ? 'text-gray-700 dark:text-neutral-200' : 'text-gray-400 dark:text-neutral-500'">
          <span class="gateway-field-label">RTT</span>
          {{gw.latency !== null ? gw.latency + ' ms' : '—'}}
        </span>

        <!-- Packet loss -->
        <span class="gateway-loss text-sm"
          :class="gw.packetLoss !== null ? 'text-gray-700 dark:text-neutral-200' : 'text-gray-400 dark:text-neutral-500'">
          <span class="gateway-field-label">Loss</span>
          {{gw.packetLoss !== null ? gw.packetLoss + '%' : '—'}}
        </span>

        <!-- HTTP probe status (when monitorRule requires HTTP) -->
        <span class="gateway-http text-sm font-mono">
          <span class="gateway-field-label">HTTP</span>
          <span v-if="gw.monitorHttp && gw.monitorHttp.url && gw.monitorRule !== 'icmp_only'" class="gateway-http-result">
            <span class="w-2 h-2 rounded-full shrink-0" style="display:inline-block;"
              :style="'background-color:' + gatewayStatusColor(gw.httpStatus || 'unknown')"></span>
            <span :style="'color:' + gatewayStatusColor(gw.httpStatus || 'unknown')">
              <span v-if="gw.httpCode !== null && gw.httpCode !== undefined" class="text-xs" style="opacity:0.75;">{{gw.httpCode}}</span>
              <span v-else class="text-xs" style="opacity:0.75;">HTTP</span>
              {{gw.httpLatency !== null ? ' ' + gw.httpLatency + ' ms' : ' —'}}
            </span>
          </span>
          <span v-else class="gateway-http-empty text-gray-400 dark:text-neutral-500">—</span>
        </span>

        <!-- Status label -->
        <span class="gateway-status text-sm font-medium"
          :style="'color:' + gatewayStatusColor(gw.status)">
          <span class="gateway-field-label">Status</span>
          {{gatewayStatusLabel(gw.status, gw)}}
        </span>
      </div>
    </div>
  </div>

  <!-- ── Section 2: Gateway Groups ──────────────────────────────── -->
  <div>
    <!-- Section header -->
    <div class="flex items-center justify-between mb-4">
      <h2 class="text-xl font-semibold dark:text-neutral-200">Gateway Groups</h2>

    </div>

    <!-- Empty state -->
    <div v-if="gatewayGroups.length === 0"
      class="content-panel text-center text-gray-400 dark:text-neutral-500 rounded-lg bg-gray-50 dark:bg-neutral-800 empty-state">
      No gateway groups defined yet.
    </div>

    <!-- Groups list -->
    <div style="display:flex; flex-direction:column; gap:12px;">
      <div v-for="grp in gatewayGroups" :key="grp.id"
        class="content-panel bg-white dark:bg-neutral-800 rounded-lg shadow-sm"
        style="padding:16px;">

        <!-- Group header -->
        <div class="gateway-group-header flex items-center justify-between gap-2 mb-2">
          <div class="gateway-group-details flex items-center gap-3">
            <span class="font-medium dark:text-neutral-200">{{grp.name}}</span>
            <span class="ui-badge text-xs bg-gray-100 dark:bg-neutral-700 text-gray-500 dark:text-neutral-400 rounded px-2 py-1">
              trigger: {{grp.trigger}}
            </span>
            <span v-if="grp.description" class="text-xs text-gray-400 dark:text-neutral-500">
              {{grp.description}}
            </span>
          </div>
          <!-- Actions -->
          <div class="gateway-actions">
            <button @click="$emit('edit-group', grp)"
              class="rounded text-gray-400 dark:text-neutral-400 transition"
              style="background:transparent;" title="Edit group">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>
              </svg>
            </button>
            <button @click="$emit('delete-group', grp)"
              class="button-danger icon-delete rounded transition"
              title="Delete group">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
              </svg>
            </button>
          </div>
        </div>

        <!-- Tiers -->
        <div v-if="grp.gateways && grp.gateways.length > 0" style="display:flex; flex-direction:column; gap:4px;">
          <!-- Group by tier -->
          <div v-for="tier in [...new Set(grp.gateways.map(e => e.tier))].sort((a, b) => a - b)" :key="tier"
            class="flex items-center gap-2 text-sm text-gray-600 dark:text-neutral-300">
            <span class="text-xs text-gray-400 dark:text-neutral-500 font-mono shrink-0" style="min-width:40px;">
              Tier {{tier}}:
            </span>
            <span v-for="entry in grp.gateways.filter(e => e.tier === tier)" :key="entry.gatewayId"
              class="flex items-center gap-1">
              <span class="w-2 h-2 rounded-full shrink-0" style="display:inline-block;"
                :style="'background-color:' + gatewayStatusColor(gatewayStatusById(entry.gatewayId))"></span>
              <span>{{gatewayNameById(entry.gatewayId)}}</span>
            </span>
          </div>
        </div>
        <div v-else class="text-xs text-gray-400 dark:text-neutral-500">
          No gateways in this group.
        </div>
      </div>
    </div>
  </div>

  <gateway-dialog v-if="showGatewayCreate" :form="gatewayCreate" :system-interfaces="systemInterfaces"
    :global-settings="globalSettings" :saving="gatewayMutationInFlight"
    @cancel="showGatewayCreate = false" @save="$emit('create-gateway')" />
  <gateway-dialog v-if="showGatewayEdit" edit-mode :form="gatewayEdit" :system-interfaces="systemInterfaces"
    :global-settings="globalSettings" :saving="gatewayMutationInFlight"
    @cancel="showGatewayEdit = false" @save="$emit('save-gateway')" />
  <gateway-group-dialog v-if="showGroupCreate" :form="groupCreate" :gateways="gateways"
    @add-gateway="$emit('add-group-gateway', groupCreate)"
    @remove-gateway="$emit('remove-group-gateway', groupCreate, $event)"
    @cancel="showGroupCreate = false" @save="$emit('create-group')" />
  <gateway-group-dialog v-if="showGroupEdit" edit-mode :form="groupEdit" :gateways="gateways"
    @add-gateway="$emit('add-group-gateway', groupEdit)"
    @remove-gateway="$emit('remove-group-gateway', groupEdit, $event)"
    @cancel="showGroupEdit = false" @save="$emit('save-group')" />
</div>
</template>
