<script setup>
defineOptions({ compatConfig: { MODE: 3 } });
defineProps({
  speedtest: Object,
  remotes: Array,
  localServerName: String,
  pageTitle: String,
  theme: String,
  speedtestDetectedTunnelIp: String,
  speedtestFromIfaces: Array,
  speedtestToIfaces: Array,
  speedtestError: String,
  speedtestResult: Object,
  speedtestRunning: Boolean,
  speedtestPingConfirmMsg: String,
  speedtestHistory: Array,
  formatBitRate: Function,
});
defineEmits([
  'close', 'change-servers', 'confirm-test', 'run-test', 'clear-history',
]);
const speedtestFromIfaceId = defineModel('speedtestFromIfaceId', { type: String });
const speedtestToIfaceId = defineModel('speedtestToIfaceId', { type: String });
const speedtestPingConfirm = defineModel('speedtestPingConfirm', { type: Boolean });
</script>

<template>
<div class="modal-overlay speedtest-overlay" @click.self="$emit('close')">
  <div class="bg-white dark:bg-neutral-700 rounded-lg modal-panel speedtest-panel">

    <div class="flex items-center justify-between" style="padding:20px 24px 0;">
      <h2 class="text-lg font-semibold dark:text-neutral-200">⚡ Speed Test</h2>
      <button @click="$emit('close')" class="text-gray-400 hover:text-gray-600 dark:hover:text-neutral-200" style="font-size:1.25rem; line-height:1;">✕</button>
    </div>

    <div style="padding:20px 24px;">

      <!-- From / To pickers -->
      <div class="speedtest-fields" style="margin-bottom:16px;">
        <div>
          <label class="text-xs font-medium text-gray-500 dark:text-neutral-400" style="display:block; margin-bottom:4px;">From (server)</label>
          <select v-content-select v-model="speedtest.fromId" @change="$emit('change-servers')" class="w-full border rounded text-sm dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200" style="padding:7px 10px;">
            <option value="__local__">🏠 {{ localServerName || pageTitle || 'Local' }}</option>
            <option v-for="r in remotes" :key="r.id" :value="r.id">🌐 {{ r.name }}</option>
          </select>
        </div>
        <div>
          <label class="text-xs font-medium text-gray-500 dark:text-neutral-400" style="display:block; margin-bottom:4px;">To (server)</label>
          <select v-content-select v-model="speedtest.toId" @change="$emit('change-servers')" class="w-full border rounded text-sm dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200" style="padding:7px 10px;">
            <option value="__local__">🏠 {{ localServerName || pageTitle || 'Local' }}</option>
            <option v-for="r in remotes" :key="r.id" :value="r.id">🌐 {{ r.name }}</option>
          </select>
        </div>
      </div>

      <!-- Via -->
      <div style="margin-bottom:16px;">
        <label class="text-xs font-medium text-gray-500 dark:text-neutral-400" style="display:block; margin-bottom:6px;">Via</label>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button v-for="opt in [{v:'auto',l:'Auto'},{v:'internet',l:'🌐 Internet'},{v:'tunnel',l:'🔒 S2S Tunnel'},{v:'manual',l:'⚙️ Manual'}]" :key="opt.v"
            @click="speedtest.via = opt.v"
            class="text-xs font-medium rounded"
            style="padding:5px 12px; border:1px solid;"
            :style="speedtest.via === opt.v
              ? 'background:#2563eb; color:#fff; border-color:#2563eb;'
              : (theme==='dark' ? 'background:#404040; color:#d4d4d4; border-color:#525252;' : 'background:var(--light-inset, #f9fafb); color:#374151; border-color:var(--light-control-border, #d1d5db);')">
            {{ opt.l }}
          </button>
        </div>

        <!-- Auto hint -->
        <div v-if="speedtest.via === 'auto'" style="font-size:0.75rem; margin-top:4px;"
          :style="{ color: speedtestDetectedTunnelIp ? '#16a34a' : '#9ca3af' }">
          {{ speedtestDetectedTunnelIp ? '✓ S2S tunnel found — will use ' + speedtestDetectedTunnelIp : 'No S2S tunnel found — will use public IP' }}
        </div>

        <!-- Tunnel: S2S auto-detected IP with optional override -->
        <div v-if="speedtest.via === 'tunnel'" style="margin-top:8px;">
          <input v-model="speedtest.tunnelIp" type="text"
            :placeholder="speedtestDetectedTunnelIp ? 'Auto: ' + speedtestDetectedTunnelIp : 'No S2S detected — enter IP'"
            class="w-full border rounded text-sm dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200"
            style="padding:7px 10px;" />
          <div v-if="speedtestDetectedTunnelIp && !speedtest.tunnelIp" style="font-size:0.75rem; color:#16a34a; margin-top:3px;">
            ✓ S2S peer found — will use {{ speedtestDetectedTunnelIp }}
          </div>
          <div v-if="!speedtestDetectedTunnelIp && !speedtest.tunnelIp" style="font-size:0.75rem; color:#f59e0b; margin-top:3px;">
            No S2S peer detected between these servers
          </div>
        </div>

        <!-- Manual: interface pickers -->
        <div v-if="speedtest.via === 'manual'" class="speedtest-fields speedtest-manual-fields" style="margin-top:8px;">
          <div>
            <label class="text-xs text-gray-500 dark:text-neutral-400" style="display:block; margin-bottom:4px;">
              Source interface (From) — iperf3 server IP
            </label>
            <select v-content-select v-model="speedtestFromIfaceId"
              class="w-full border rounded text-sm dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200"
              style="padding:7px 10px;">
              <option value="" disabled>Select…</option>
              <option v-for="i in speedtestFromIfaces" :key="i.id" :value="i.id">
                {{ i.name || i.id }} — {{ i.address }}
              </option>
            </select>
            <div v-if="!speedtestFromIfaces.length" style="font-size:0.75rem; color:#9ca3af; margin-top:3px;">
              No active interfaces
            </div>
          </div>
          <div>
            <label class="text-xs text-gray-500 dark:text-neutral-400" style="display:block; margin-bottom:4px;">
              Destination interface (To) — iperf3 client bind
            </label>
            <select v-content-select v-model="speedtestToIfaceId"
              class="w-full border rounded text-sm dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200"
              style="padding:7px 10px;">
              <option value="">Any (no bind)</option>
              <option v-for="i in speedtestToIfaces" :key="i.id" :value="i.id">
                {{ i.name || i.id }} — {{ i.address }}
              </option>
            </select>
            <div v-if="!speedtestToIfaces.length" style="font-size:0.75rem; color:#9ca3af; margin-top:3px;">
              No active interfaces
            </div>
          </div>
        </div>
      </div>

      <!-- Duration / Streams -->
      <div class="speedtest-fields" style="margin-bottom:20px;">
        <div>
          <label class="text-xs font-medium text-gray-500 dark:text-neutral-400" style="display:block; margin-bottom:4px;">Duration (sec)</label>
          <select v-content-select v-model="speedtest.duration" class="w-full border rounded text-sm dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200" style="padding:7px 10px;">
            <option :value="5">5</option>
            <option :value="10">10</option>
            <option :value="20">20</option>
            <option :value="30">30</option>
          </select>
        </div>
        <div>
          <label class="text-xs font-medium text-gray-500 dark:text-neutral-400" style="display:block; margin-bottom:4px;">Parallel streams</label>
          <select v-content-select v-model="speedtest.streams" class="w-full border rounded text-sm dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200" style="padding:7px 10px;">
            <option :value="1">1</option>
            <option :value="4">4</option>
            <option :value="8">8</option>
            <option :value="16">16</option>
          </select>
        </div>
      </div>

      <!-- Error -->
      <div v-if="speedtestError" class="speedtest-error" role="alert">
        {{ speedtestError }}
      </div>

      <!-- Result -->
      <div v-if="speedtestResult" class="speedtest-result">
        <div class="speedtest-fields text-center">
          <div>
            <div class="speedtest-rate speedtest-upload">{{ formatBitRate(speedtestResult.sendMbps * 1e6) }}</div>
            <div style="font-size:0.75rem; margin-top:2px;">↑ Upload</div>
          </div>
          <div>
            <div class="speedtest-rate speedtest-download">{{ formatBitRate(speedtestResult.recvMbps * 1e6) }}</div>
            <div style="font-size:0.75rem; margin-top:2px;">↓ Download</div>
          </div>
        </div>
        <div class="speedtest-result-details">
          <span v-if="speedtestResult.latencyMs">⏱ {{ speedtestResult.latencyMs.toFixed(1) }} ms RTT</span>
          <span v-if="speedtestResult.retransmits">↩ {{ speedtestResult.retransmits }} retransmits</span>
        </div>
      </div>

      <!-- Progress -->
      <div v-if="speedtestRunning" style="text-align:center; padding:12px 0; color:#6b7280; font-size:0.875rem;">
        <span>Running iperf3 ({{ speedtest.duration }}s)…</span>
      </div>

      <!-- Ping confirmation -->
      <div v-if="speedtestPingConfirm" style="background:#fef3c7; border:1px solid #f59e0b; border-radius:8px; padding:12px 14px; margin-bottom:14px;">
        <div style="font-size:0.85rem; color:#92400e; margin-bottom:10px;">⚠️ {{ speedtestPingConfirmMsg }}</div>
        <div style="display:flex; gap:8px;">
          <button @click="$emit('confirm-test')"
            class="text-sm font-medium rounded"
            style="padding:6px 14px; background:#2563eb; color:#fff;">
            Run anyway
          </button>
          <button @click="speedtestPingConfirm = false"
            class="text-sm font-medium rounded modal-action modal-action-cancel"
            style="padding:6px 14px; background:var(--badge-neutral-bg); color:var(--badge-neutral-text);">
            Cancel
          </button>
        </div>
      </div>

      <!-- Run button -->
      <button @click="$emit('run-test')"
        :disabled="speedtestRunning || speedtest.fromId === speedtest.toId"
        class="w-full text-white rounded-lg font-medium text-sm"
        :style="(speedtestRunning || speedtest.fromId === speedtest.toId)
          ? 'background:#9ca3af; cursor:not-allowed; padding:10px;'
          : 'background:#2563eb; cursor:pointer; padding:10px;'">
        {{ speedtestRunning ? 'Running…' : 'Run Speed Test' }}
      </button>

      <!-- History -->
      <div v-if="speedtestHistory.length" style="margin-top:20px;">
        <div class="flex items-center justify-between" style="margin-bottom:8px;">
          <span class="text-xs font-medium text-gray-500 dark:text-neutral-400">History</span>
          <button @click="$emit('clear-history')" class="text-xs" style="color:#dc2626;">Clear</button>
        </div>
        <div class="speedtest-history">
          <table class="w-full text-xs">
            <thead>
              <tr :style="{ color: theme === 'dark' ? '#a3a3a3' : '#6b7280' }">
                <th class="text-left" style="padding:3px 6px 3px 0;">Route</th>
                <th class="text-right" style="padding:3px 4px;">↑ Upload</th>
                <th class="text-right" style="padding:3px 4px;">↓ Download</th>
                <th class="text-right" style="padding:3px 0;">RTT ms</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="r in speedtestHistory" :key="r.id"
                :style="{ borderTop: theme === 'dark' ? '1px solid #404040' : '1px solid #f3f4f6' }">
                <td style="padding:4px 6px 4px 0;">
                  <div :style="{ color: theme === 'dark' ? '#e5e5e5' : '#111827' }">{{ r.fromServer }} → {{ r.toServer }}</div>
                  <div :style="{ color: theme === 'dark' ? '#737373' : '#9ca3af' }">
                    {{ r.startedAt ? new Date(r.startedAt).toLocaleString() : '' }}
                    · {{ r.duration }}s · {{ r.streams }}×
                    · <span :style="{ color: r.via === 'tunnel' || r.via === 'manual' ? '#8b5cf6' : '#6b7280' }">{{ r.via === 'manual' ? '🔒 tunnel (manual)' : r.via === 'tunnel' ? '🔒 tunnel' : r.via === 'internet' ? '🌐 internet' : '—' }}</span>
                  </div>
                  <div v-if="r.status === 'error'" style="color:#dc2626;">{{ r.error }}</div>
                  <div v-if="r.status === 'running'" style="color:#f59e0b;">running…</div>
                </td>
                <td class="text-right" style="padding:4px;" :style="{ color: r.sendMbps != null ? '#16a34a' : '#9ca3af' }">
                  {{ r.sendMbps != null ? formatBitRate(r.sendMbps * 1e6) : '—' }}
                </td>
                <td class="text-right" style="padding:4px;" :style="{ color: r.recvMbps != null ? '#2563eb' : '#9ca3af' }">
                  {{ r.recvMbps != null ? formatBitRate(r.recvMbps * 1e6) : '—' }}
                </td>
                <td class="text-right" style="padding:4px 0;" :style="{ color: theme === 'dark' ? '#a3a3a3' : '#6b7280' }">
                  {{ r.latencyMs ? r.latencyMs.toFixed(1) : '—' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</div>
</template>
