<script setup>
import { contentSelectDirective } from '../../../www/js/select-width.js';

defineOptions({ compatConfig: { MODE: 3 } });
defineProps({
  form: { type: Object, required: true },
  systemInterfaces: { type: Array, required: true },
  globalSettings: { type: Object, required: true },
  editMode: Boolean,
  saving: Boolean,
});
defineEmits(['cancel', 'save']);

const vContentSelect = {
  mounted: contentSelectDirective.inserted,
  updated: contentSelectDirective.componentUpdated,
  unmounted: contentSelectDirective.unbind,
};
</script>

<template>
<div class="modal-overlay">
  <div class="bg-white dark:bg-neutral-700 modal-panel modal-panel-480">

    <!-- Header -->
    <div class="modal-header dark:border-neutral-600">
      <h2 class="text-xl font-medium dark:text-neutral-200">{{ editMode ? 'Edit Gateway' : 'New Gateway' }}</h2>
    </div>

    <!-- Body -->
    <div class="modal-body">

      <!-- Name -->
      <div>
        <label class="block text-sm font-medium dark:text-neutral-300 mb-1">Name <span class="text-red-500">*</span></label>
        <input v-model="form.name" type="text" :placeholder="editMode ? undefined : 'e.g. VPS-Frankfurt'"
          class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 text-sm">
      </div>

      <!-- Interface -->
      <div>
        <label class="block text-sm font-medium dark:text-neutral-300 mb-1">Interface <span class="text-red-500">*</span></label>
        <select v-content-select v-model="form.interface"
          class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 text-sm">
          <option value="">— select interface —</option>
          <option v-for="iface in systemInterfaces" :key="iface.name" :value="iface.name">
            {{ iface.label || iface.name }}{{ iface.operstate ? ' (' + iface.operstate + ')' : '' }}
          </option>
        </select>
      </div>

      <!-- Gateway IP + Monitor Address -->
      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="block text-sm font-medium dark:text-neutral-300 mb-1">Gateway IP <span class="text-red-500">*</span></label>
          <input v-model="form.gatewayIP" type="text" placeholder="e.g. 192.168.1.1"
            class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 text-sm font-mono">
          <p class="text-xs text-gray-400 dark:text-neutral-500 mt-1">Next-hop IP (for routing)</p>
        </div>
        <div>
          <label class="block text-sm font-medium dark:text-neutral-300 mb-1">Monitor IP <span class="text-gray-400 text-xs font-normal">(optional)</span></label>
          <input v-model="form.monitorAddress" type="text" :placeholder="form.gatewayIP || 'same as Gateway IP'"
            class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 text-sm font-mono">
          <p v-if="form.monitorAddress && form.monitorAddress !== form.gatewayIP && /^(wg|awg)/.test(form.interface)" class="text-xs text-amber-600 mt-1">This target is checked through the tunnel. Internet targets require remote forwarding and egress NAT for this tunnel's source address; client-subnet NAT may not cover it.</p>
          <p class="text-xs text-gray-400 dark:text-neutral-500 mt-1">Ping target; blank = Gateway IP</p>
        </div>
      </div>

      <!-- IPv6 (optional) -->
      <div class="grid grid-cols-2 gap-4">
        <div>
          <label class="block text-sm font-medium dark:text-neutral-300 mb-1">Gateway IPv6 <span class="text-gray-400 text-xs font-normal">(optional)</span></label>
          <input v-model="form.gatewayIPv6" type="text" placeholder="e.g. 2001:db8::1"
            class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 text-sm font-mono">
          <p class="text-xs text-gray-400 dark:text-neutral-500 mt-1">IPv6 next hop; blank = use the interface's own IPv6 address</p>
        </div>
        <div>
          <label class="block text-sm font-medium dark:text-neutral-300 mb-1">Monitor IPv6 <span class="text-gray-400 text-xs font-normal">(optional)</span></label>
          <input v-model="form.monitorAddressV6" type="text" placeholder="e.g. 2606:4700:4700::1111"
            class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 text-sm font-mono">
          <p class="text-xs text-gray-400 dark:text-neutral-500 mt-1">ICMPv6 target; blank = IPv6 health follows the IPv4 probe</p>
        </div>
      </div>

      <!-- Monitor toggle -->
      <div class="flex items-center gap-3">
        <label class="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" v-model="form.monitor" class="w-4 h-4">
          <span class="text-sm dark:text-neutral-300">Enable monitoring</span>
        </label>
      </div>

      <!-- Monitor params (only if enabled) -->
      <div v-if="form.monitor">
        <p class="text-xs font-semibold uppercase text-gray-400 dark:text-neutral-500 mb-2 tracking-wide">Monitor Parameters</p>
        <div class="grid grid-cols-3 gap-3">
          <div>
            <label class="block text-xs font-medium dark:text-neutral-300 mb-1">ICMP Interval (s)</label>
            <input v-model.number="form.monitorInterval" type="number" min="1"
              class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
          </div>
          <div>
            <label class="block text-xs font-medium dark:text-neutral-300 mb-1">Window override (s)</label>
            <input v-model.number="form.windowSeconds" type="number" min="10"
              :placeholder="editMode ? form.monitorDefaults?.gatewayWindowSeconds : globalSettings.gatewayWindowSeconds"
              class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
            <p class="text-xs text-gray-400 dark:text-neutral-500 mt-1">Leave empty to use the window from Settings.</p>
          </div>
          <div>
            <label class="block text-xs font-medium dark:text-neutral-300 mb-1">Latency threshold (ms)</label>
            <input v-model.number="form.latencyThreshold" type="number" min="1"
              class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
          </div>
        </div>
        <p v-if="!editMode" class="text-xs text-gray-400 dark:text-neutral-500 mt-1">
          Status by packet loss: ≥{{globalSettings.gatewayHealthyThreshold}}% → Healthy · ≥{{globalSettings.gatewayDegradedThreshold}}% → Degraded · else → Down
        </p>
        <dl v-else-if="form.monitorDefaults" class="grid grid-cols-3 gap-3 mt-3 text-xs dark:text-neutral-300">
          <div>
            <dt>Window (sec)</dt>
            <dd>{{ form.windowSeconds || form.monitorDefaults.gatewayWindowSeconds }}
              · {{ form.windowSeconds ? 'Override' : 'From Settings' }}</dd>
          </div>
          <div>
            <dt>Healthy probe success (%)</dt>
            <dd>{{ form.monitorDefaults.gatewayHealthyThreshold }} · From Settings</dd>
          </div>
          <div>
            <dt>Degraded probe success (%)</dt>
            <dd>{{ form.monitorDefaults.gatewayDegradedThreshold }} · From Settings</dd>
          </div>
        </dl>
        <p v-else class="text-xs text-gray-500 dark:text-neutral-400 mt-3">
          {{ form.monitorDefaultsError ? 'Could not load Gateway Monitor settings.' : 'Loading Gateway Monitor settings…' }}
        </p>
      </div>

      <!-- Health Decision Rule -->
      <div v-if="form.monitor">
        <p class="text-xs font-semibold uppercase text-gray-400 dark:text-neutral-500 mb-2 tracking-wide">Health Decision Rule</p>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button"
            v-for="rule in [{v:'icmp_only',l:'ICMP only'},{v:'http_only',l:'HTTP only'},{v:'all',l:'All (AND)'},{v:'any',l:'Any (OR)'}]"
            :key="rule.v"
            @click="form.monitorRule = rule.v"
            class="px-3 py-1 text-xs rounded border dark:border-neutral-500"
            :style="form.monitorRule === rule.v ? 'background:#7c3aed; color:#fff; border-color:#7c3aed;' : 'background:transparent;'">
            {{rule.l}}
          </button>
        </div>
        <p class="text-xs text-gray-400 dark:text-neutral-500 mt-1">
          ICMP only — ping only · HTTP only — HTTP only · All — both must pass · Any — either passes
        </p>
      </div>

      <!-- HTTP Probe (when rule requires HTTP) -->
      <div v-if="form.monitor && form.monitorRule !== 'icmp_only'">
        <p class="text-xs font-semibold uppercase text-gray-400 dark:text-neutral-500 mb-2 tracking-wide">HTTP Probe</p>
        <div style="display:flex; flex-direction:column; gap:8px;">
          <div>
            <label class="block text-xs font-medium dark:text-neutral-300 mb-1">URL <span class="text-red-500">*</span></label>
            <input v-model="form.monitorHttp.url" type="text" placeholder="https://example.com"
              class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 font-mono">
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:8px;">
            <div>
              <label class="block text-xs font-medium dark:text-neutral-300 mb-1">Expected status</label>
              <input v-model.number="form.monitorHttp.expectedStatus" type="number" min="100" max="599"
                class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
            </div>
            <div>
              <label class="block text-xs font-medium dark:text-neutral-300 mb-1">Interval (s)</label>
              <input v-model.number="form.monitorHttp.interval" type="number" min="5"
                class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
            </div>
            <div>
              <label class="block text-xs font-medium dark:text-neutral-300 mb-1">Timeout (s)</label>
              <input v-model.number="form.monitorHttp.timeout" type="number" min="1" max="30"
                class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
            </div>
          </div>
        </div>
      </div>

      <!-- Description -->
      <div>
        <label class="block text-sm font-medium dark:text-neutral-300 mb-1">Description</label>
        <input v-model="form.description" type="text" placeholder="Optional note"
          class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 text-sm">
      </div>
    </div>

    <!-- Admin Down -->
    <div v-if="editMode" class="mt-4 flex items-center gap-3 rounded-lg"
      style="padding:10px 14px; background: rgba(239,68,68,0.08); border:1px solid rgba(239,68,68,0.25);">
      <input type="checkbox" id="gatewayAdminDown" v-model="form.adminDown" class="w-4 h-4">
      <label for="gatewayAdminDown" class="text-sm font-medium cursor-pointer select-none"
        style="color:#ef4444;">
        Admin Down — disable this gateway (monitoring continues, traffic stops)
      </label>
    </div>

    <!-- Footer -->
    <div class="modal-section dark:border-neutral-600">
      <div class="flex gap-3 justify-end">
        <button @click="$emit('cancel')"
          class="px-4 py-2 border border-gray-300 dark:border-neutral-500 rounded dark:text-neutral-200 text-sm transition modal-action modal-action-cancel">
          Cancel
        </button>
        <button @click="$emit('save')" :disabled="saving"
          class="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded text-sm font-medium transition"
          :class="{ 'modal-action modal-action-save': editMode }">
          {{ editMode ? 'Save Changes' : 'Create Gateway' }}
        </button>
      </div>
    </div>
  </div>
</div>
</template>
