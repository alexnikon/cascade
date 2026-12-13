<script setup>
defineProps({
  speedtest: Object,
  remotes: Array,
  localServerName: String,
  pageTitle: String,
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
const emit = defineEmits([
  'close', 'change-servers', 'confirm-test', 'run-test', 'clear-history',
]);
const speedtestFromIfaceId = defineModel('speedtestFromIfaceId', { type: String });
const speedtestToIfaceId = defineModel('speedtestToIfaceId', { type: String });
const speedtestPingConfirm = defineModel('speedtestPingConfirm', { type: Boolean });
const routeOptions = [
  { value: 'auto', label: 'Auto' },
  { value: 'internet', label: 'Internet' },
  { value: 'tunnel', label: 'S2S Tunnel' },
  { value: 'manual', label: 'Manual' },
];

function closeDialog() {
  speedtestPingConfirm.value = false;
  emit('close');
}
</script>

<template>
<div class="modal-overlay speedtest-overlay" @click.self="closeDialog">
  <div class="bg-white dark:bg-neutral-700 rounded-lg modal-panel speedtest-panel"
    role="dialog" aria-modal="true" aria-labelledby="speedtest-title">

    <div class="modal-header speedtest-header">
      <h2 id="speedtest-title" class="dark:text-neutral-200">Speed Test</h2>
    </div>

    <div class="modal-body speedtest-body">

      <!-- From / To pickers -->
      <div class="speedtest-fields">
        <div>
          <label for="speedtest-from" class="speedtest-label">From server</label>
          <select v-content-select id="speedtest-from" v-model="speedtest.fromId" @change="$emit('change-servers')" class="w-full border rounded text-sm dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
            <option value="__local__">{{ localServerName || pageTitle || 'Local' }}</option>
            <option v-for="r in remotes" :key="r.id" :value="r.id">{{ r.name }}</option>
          </select>
        </div>
        <div>
          <label for="speedtest-to" class="speedtest-label">To server</label>
          <select v-content-select id="speedtest-to" v-model="speedtest.toId" @change="$emit('change-servers')" class="w-full border rounded text-sm dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
            <option value="__local__">{{ localServerName || pageTitle || 'Local' }}</option>
            <option v-for="r in remotes" :key="r.id" :value="r.id">{{ r.name }}</option>
          </select>
        </div>
      </div>

      <!-- Via -->
      <div>
        <span id="speedtest-via" class="speedtest-label">Via</span>
        <div class="speedtest-route-options" role="group" aria-labelledby="speedtest-via">
          <button v-for="option in routeOptions" :key="option.value" type="button"
            @click="speedtest.via = option.value" class="text-xs font-medium"
            :aria-pressed="speedtest.via === option.value">
            {{ option.label }}
          </button>
        </div>

        <!-- Auto hint -->
        <div v-if="speedtest.via === 'auto'" style="font-size:0.75rem; margin-top:4px;"
          :style="{ color: speedtestDetectedTunnelIp ? '#16a34a' : '#9ca3af' }">
          {{ speedtestDetectedTunnelIp ? '✓ S2S tunnel found — will use ' + speedtestDetectedTunnelIp : 'No S2S tunnel found — will use public IP' }}
        </div>

        <!-- Tunnel: S2S auto-detected IP with optional override -->
        <div v-if="speedtest.via === 'tunnel'" style="margin-top:8px;">
          <input v-model="speedtest.tunnelIp" type="text" aria-label="S2S tunnel IP"
            :placeholder="speedtestDetectedTunnelIp ? 'Auto: ' + speedtestDetectedTunnelIp : 'No S2S detected — enter IP'"
            class="w-full border rounded text-sm dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200" />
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
            <label for="speedtest-source-interface" class="speedtest-label">
              Source interface (From) — iperf3 server IP
            </label>
            <select v-content-select id="speedtest-source-interface" v-model="speedtestFromIfaceId"
              class="w-full border rounded text-sm dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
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
            <label for="speedtest-destination-interface" class="speedtest-label">
              Destination interface (To) — iperf3 client bind
            </label>
            <select v-content-select id="speedtest-destination-interface" v-model="speedtestToIfaceId"
              class="w-full border rounded text-sm dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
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
      <div class="speedtest-fields speedtest-measurement-fields">
        <div>
          <label for="speedtest-duration" class="speedtest-label">Duration (sec)</label>
          <select v-content-select id="speedtest-duration" v-model="speedtest.duration" class="w-full border rounded text-sm dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
            <option :value="5">5</option>
            <option :value="10">10</option>
            <option :value="20">20</option>
            <option :value="30">30</option>
          </select>
        </div>
        <div>
          <label for="speedtest-streams" class="speedtest-label">Parallel streams</label>
          <select v-content-select id="speedtest-streams" v-model="speedtest.streams" class="w-full border rounded text-sm dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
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

      <div v-if="speedtestPingConfirm" class="speedtest-confirmation" role="alert">
        {{ speedtestPingConfirmMsg }}
      </div>

      <!-- History -->
      <section v-if="speedtestHistory.length" aria-labelledby="speedtest-history-title">
        <div class="flex items-center justify-between mb-2">
          <h3 id="speedtest-history-title" class="text-sm font-medium">History</h3>
          <button type="button" @click="$emit('clear-history')" class="text-xs">Clear</button>
        </div>
        <table class="speedtest-history text-xs" role="table" aria-labelledby="speedtest-history-title">
          <thead role="rowgroup">
            <tr role="row">
              <th scope="col" role="columnheader">Route</th>
              <th scope="col" role="columnheader">Upload</th>
              <th scope="col" role="columnheader">Download</th>
              <th scope="col" role="columnheader">RTT</th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            <tr v-for="r in speedtestHistory" :key="r.id" role="row">
              <td class="speedtest-history-route" role="cell">
                <div class="font-medium">{{ r.fromServer }} → {{ r.toServer }}</div>
                <div class="speedtest-history-meta">
                  {{ r.startedAt ? new Date(r.startedAt).toLocaleString() : '' }}
                  · {{ r.duration }}s · {{ r.streams }}×
                  · <span>{{ r.via === 'manual' ? '🔒 tunnel (manual)' : r.via === 'tunnel' ? '🔒 tunnel' : r.via === 'internet' ? '🌐 internet' : '—' }}</span>
                </div>
                <div v-if="r.status === 'error'" class="speedtest-history-error">{{ r.error }}</div>
                <div v-if="r.status === 'running'" class="speedtest-history-running">Running…</div>
              </td>
              <td role="cell">
                <span class="speedtest-history-label" aria-hidden="true">Upload</span>
                <span :class="{ 'speedtest-upload': r.sendMbps != null }">{{ r.sendMbps != null ? formatBitRate(r.sendMbps * 1e6) : '—' }}</span>
              </td>
              <td role="cell">
                <span class="speedtest-history-label" aria-hidden="true">Download</span>
                <span :class="{ 'speedtest-download': r.recvMbps != null }">{{ r.recvMbps != null ? formatBitRate(r.recvMbps * 1e6) : '—' }}</span>
              </td>
              <td role="cell">
                <span class="speedtest-history-label" aria-hidden="true">RTT</span>
                {{ r.latencyMs != null ? r.latencyMs.toFixed(1) + ' ms' : '—' }}
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    </div>
    <div class="modal-footer speedtest-footer">
      <button type="button" class="modal-action modal-action-cancel text-sm font-medium" @click="closeDialog">
        {{ speedtestRunning ? 'Close' : 'Cancel' }}
      </button>
      <template v-if="speedtestPingConfirm">
        <button type="button" class="text-sm font-medium" @click="speedtestPingConfirm = false">Back</button>
        <button type="button" class="action-primary text-sm font-medium" @click="$emit('confirm-test')">Run anyway</button>
      </template>
      <button v-else type="button" class="action-primary text-sm font-medium" @click="$emit('run-test')"
        :disabled="speedtestRunning || speedtest.fromId === speedtest.toId">
        {{ speedtestRunning ? 'Running…' : 'Run Speed Test' }}
      </button>
    </div>
  </div>
</div>
</template>

<style scoped>
.speedtest-overlay {
  display: flex;
  flex-direction: column;
}

.modal-panel.speedtest-panel {
  flex: 0 0 auto;
  width: 100%;
  max-width: 580px !important;
  margin: auto;
}

.speedtest-header,
.speedtest-footer {
  padding-block: 12px;
}

.speedtest-body {
  gap: 12px;
  padding-block: 14px;
}

.speedtest-label,
.speedtest-history-meta,
.speedtest-history-label,
.speedtest-history th {
  color: var(--badge-neutral-text);
}

.speedtest-label {
  display: block;
  margin-bottom: 4px;
  font-size: 0.75rem;
  font-weight: 500;
}

.speedtest-fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 12px;
}

.speedtest-fields select {
  width: 100%;
  min-width: 0;
}

.speedtest-measurement-fields {
  grid-template-columns: repeat(2, minmax(0, 8rem));
}

.speedtest-route-options {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.speedtest-result {
  background: var(--surface-inset, var(--badge-neutral-bg));
  color: var(--badge-neutral-text);
  border-radius: 8px;
  padding: 12px;
}

.speedtest-rate {
  font-size: clamp(1.125rem, 4vw, 1.75rem);
  font-weight: 700;
  overflow-wrap: anywhere;
}

.speedtest-upload { color: var(--badge-green-text); }
.speedtest-download { color: var(--badge-blue-text); }

.speedtest-result-details {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 4px 12px;
  margin-top: 8px;
  font-size: 0.8rem;
}

.speedtest-error,
.speedtest-confirmation {
  border-radius: 6px;
  padding: 8px 10px;
  font-size: 0.8125rem;
  overflow-wrap: anywhere;
}

.speedtest-error {
  background: var(--badge-red-bg);
  color: var(--badge-red-text);
}

.speedtest-confirmation {
  background: var(--badge-orange-bg);
  color: var(--badge-orange-text);
}

.speedtest-panel .speedtest-history {
  width: 100%;
  min-width: 0;
}

.speedtest-history :is(th, td) {
  padding: 6px 0 6px 8px;
  text-align: right;
}

.speedtest-history :is(th, td):first-child {
  padding-left: 0;
  text-align: left;
}

.speedtest-history td {
  border-top: 1px solid var(--list-separator);
  vertical-align: top;
}

.speedtest-history td:where(:not(:first-child)) { white-space: nowrap; }
.speedtest-history-route { overflow-wrap: anywhere; }
.speedtest-history-label { display: none; }
.speedtest-history-error { color: var(--badge-red-text); }
.speedtest-history-running { color: var(--badge-orange-text); }

@media (max-width: 560px) {
  .speedtest-manual-fields { grid-template-columns: minmax(0, 1fr); }

  .speedtest-history,
  .speedtest-history tbody { display: block; }

  .speedtest-history thead {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  .speedtest-history tbody tr {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 4px 8px;
    padding-block: 8px;
    border-top: 1px solid var(--list-separator);
  }

  .speedtest-history tbody td {
    padding: 0;
    border: 0;
    text-align: left;
    white-space: normal;
    overflow-wrap: anywhere;
  }

  .speedtest-history-route { grid-column: 1 / -1; }
  .speedtest-history-label { display: block; }
}
</style>
