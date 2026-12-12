<script setup>
import { ref, watch } from 'vue';
import { contentSelectDirective } from '../../www/js/select-width.js';

defineOptions({ compatConfig: { MODE: 3 } });
const props = defineProps({
  theme: String,
  pingRouterIfaces: { type: Array, required: true },
  terminalLines: { type: Array, required: true },
  pingRunning: Boolean,
  traceRunning: Boolean,
});
defineEmits(['start-ping', 'stop-ping', 'start-trace', 'stop-trace', 'clear-output']);

const pingHost = defineModel('pingHost', { type: String, required: true });
const pingSource = defineModel('pingSource', { type: String, required: true });
const pingCount = defineModel('pingCount', { type: [Number, String], required: true });
const pingSize = defineModel('pingSize', { type: [Number, String], required: true });
const pingTos = defineModel('pingTos', { type: [Number, String], required: true });
const pingDf = defineModel('pingDf', { type: Boolean, required: true });
const traceHost = defineModel('traceHost', { type: String, required: true });
const traceSource = defineModel('traceSource', { type: String, required: true });
const traceType = defineModel('traceType', { type: String, required: true });

const terminal = ref(null);
watch(() => props.terminalLines, () => {
  if (terminal.value) terminal.value.scrollTop = terminal.value.scrollHeight;
}, { deep: 1, flush: 'post' });

// The legacy entry still uses the Vue 2 hook names.
const vContentSelect = {
  mounted: contentSelectDirective.inserted,
  updated: contentSelectDirective.componentUpdated,
  unmounted: contentSelectDirective.unbind,
};
</script>

<template>
<!-- Diagnostics Page                                               -->
<!-- ============================================================== -->
<div class="diagnostics-page">

  <div>

    <!-- Utility cards row -->
    <div class="diag-utilities-grid">

    <!-- Ping section -->
    <div class="diag-utility-card rounded-lg"
      :style="{ background: theme==='dark'?'#262626':'var(--light-inset, #f9fafb)', border: '1px solid ' + (theme==='dark'?'#404040':'var(--light-divider, #e5e7eb)') }">

      <div style="font-size:0.95rem; font-weight:600; margin-bottom:16px;"
        :style="{ color: theme==='dark'?'#f5f5f5':'#111827' }">Ping</div>

      <!-- Form row 1: destination + source -->
      <div class="diag-utility-fields" style="display:flex; flex-wrap:wrap; gap:12px; margin-bottom:12px; align-items:flex-end;">
        <div style="flex:2; min-width:180px;">
          <label style="display:block; font-size:0.75rem; font-weight:500; margin-bottom:4px;"
            :style="{ color: theme==='dark'?'#a3a3a3':'#6b7280' }">Destination *</label>
          <input v-model="pingHost" @keyup.enter="!pingRunning && $emit('start-ping')"
            placeholder="8.8.8.8 or hostname"
            class="rounded"
            style="width:100%; padding:7px 10px; font-size:0.875rem; border:1px solid;"
            :style="{ background: theme==='dark'?'#1a1a1a':'#fff', color: theme==='dark'?'#f5f5f5':'#111827', borderColor: theme==='dark'?'#525252':'var(--light-control-border, #d1d5db)' }" />
        </div>
        <div style="flex:2; min-width:160px;">
          <label style="display:block; font-size:0.75rem; font-weight:500; margin-bottom:4px;"
            :style="{ color: theme==='dark'?'#a3a3a3':'#6b7280' }">Source interface</label>
          <select v-content-select v-model="pingSource" class="rounded"
            style="width:100%; padding:7px 10px; font-size:0.875rem; border:1px solid;"
            :style="{ background: theme==='dark'?'#1a1a1a':'#fff', color: theme==='dark'?'#f5f5f5':'#111827', borderColor: theme==='dark'?'#525252':'var(--light-control-border, #d1d5db)' }">
            <option value="">Auto (by routing table)</option>
            <option v-for="iface in pingRouterIfaces" :key="iface.name" :value="iface.name">{{ iface.label || iface.name }}{{ iface.addrs && iface.addrs.length ? ' (' + iface.addrs[0] + ')' : '' }}</option>
          </select>
        </div>
      </div>

      <!-- Form row 2: count, size, DF, ToS -->
      <div class="diag-utility-fields" style="display:flex; flex-wrap:wrap; gap:12px; margin-bottom:16px; align-items:flex-end;">
        <div style="flex:1; min-width:80px;">
          <label style="display:block; font-size:0.75rem; font-weight:500; margin-bottom:4px;"
            :style="{ color: theme==='dark'?'#a3a3a3':'#6b7280' }">Count</label>
          <input v-model.number="pingCount" type="number" min="1" max="20"
            class="rounded"
            style="width:100%; padding:7px 10px; font-size:0.875rem; border:1px solid;"
            :style="{ background: theme==='dark'?'#1a1a1a':'#fff', color: theme==='dark'?'#f5f5f5':'#111827', borderColor: theme==='dark'?'#525252':'var(--light-control-border, #d1d5db)' }" />
        </div>
        <div style="flex:1; min-width:100px;">
          <label style="display:block; font-size:0.75rem; font-weight:500; margin-bottom:4px;"
            :style="{ color: theme==='dark'?'#a3a3a3':'#6b7280' }">Payload size (bytes)</label>
          <input v-model.number="pingSize" type="number" min="0" max="65507" placeholder="56"
            class="rounded"
            style="width:100%; padding:7px 10px; font-size:0.875rem; border:1px solid;"
            :style="{ background: theme==='dark'?'#1a1a1a':'#fff', color: theme==='dark'?'#f5f5f5':'#111827', borderColor: theme==='dark'?'#525252':'var(--light-control-border, #d1d5db)' }" />
        </div>
        <div style="flex:1; min-width:80px;">
          <label style="display:block; font-size:0.75rem; font-weight:500; margin-bottom:4px;"
            :style="{ color: theme==='dark'?'#a3a3a3':'#6b7280' }">ToS (0–255)</label>
          <input v-model.number="pingTos" type="number" min="0" max="255" placeholder="0"
            class="rounded"
            style="width:100%; padding:7px 10px; font-size:0.875rem; border:1px solid;"
            :style="{ background: theme==='dark'?'#1a1a1a':'#fff', color: theme==='dark'?'#f5f5f5':'#111827', borderColor: theme==='dark'?'#525252':'var(--light-control-border, #d1d5db)' }" />
        </div>
        <div style="flex:0; min-width:80px; padding-bottom:8px;">
          <label style="display:flex; align-items:center; gap:6px; cursor:pointer; font-size:0.875rem;"
            :style="{ color: theme==='dark'?'#d4d4d4':'#374151' }">
            <input type="checkbox" v-model="pingDf" style="cursor:pointer;" />
            DF bit
          </label>
        </div>
      </div>

      <!-- Action buttons -->
      <div class="diag-utility-actions" style="display:flex; gap:8px;">
        <button @click="$emit('start-ping')" :disabled="pingRunning || !pingHost.trim()"
          class="ui-standard-action text-sm text-white rounded"
          style="border:none; cursor:pointer; font-weight:500;"
          :style="{ background: pingRunning || !pingHost.trim() ? '#6b7280' : '#2563eb', cursor: pingRunning || !pingHost.trim() ? 'not-allowed' : 'pointer' }">
          {{ pingRunning ? 'Pinging…' : 'Ping' }}
        </button>
        <button v-if="pingRunning" @click="$emit('stop-ping')"
          class="text-sm rounded"
          style="padding:7px 16px; border:none; cursor:pointer; font-weight:500; background:#ef4444; color:#fff;">
          Stop
        </button>
      </div>

    </div>

    <!-- Traceroute section -->
    <div class="diag-utility-card rounded-lg"
      :style="{ background: theme==='dark'?'#262626':'var(--light-inset, #f9fafb)', border: '1px solid ' + (theme==='dark'?'#404040':'var(--light-divider, #e5e7eb)') }">

      <div style="font-size:0.95rem; font-weight:600; margin-bottom:16px;"
        :style="{ color: theme==='dark'?'#f5f5f5':'#111827' }">Traceroute</div>

      <!-- Destination -->
      <div style="margin-bottom:12px;">
        <label style="display:block; font-size:0.75rem; font-weight:500; margin-bottom:4px;"
          :style="{ color: theme==='dark'?'#a3a3a3':'#6b7280' }">Destination *</label>
        <input v-model="traceHost" @keyup.enter="!traceRunning && $emit('start-trace')"
          placeholder="8.8.8.8 or hostname"
          class="rounded"
          style="width:100%; padding:7px 10px; font-size:0.875rem; border:1px solid; box-sizing:border-box;"
          :style="{ background: theme==='dark'?'#1a1a1a':'#fff', color: theme==='dark'?'#f5f5f5':'#111827', borderColor: theme==='dark'?'#525252':'var(--light-control-border, #d1d5db)' }" />
      </div>

      <!-- Source interface -->
      <div style="margin-bottom:12px;">
        <label style="display:block; font-size:0.75rem; font-weight:500; margin-bottom:4px;"
          :style="{ color: theme==='dark'?'#a3a3a3':'#6b7280' }">Source interface</label>
        <select v-content-select v-model="traceSource" class="rounded"
          style="width:100%; padding:7px 10px; font-size:0.875rem; border:1px solid;"
          :style="{ background: theme==='dark'?'#1a1a1a':'#fff', color: theme==='dark'?'#f5f5f5':'#111827', borderColor: theme==='dark'?'#525252':'var(--light-control-border, #d1d5db)' }">
          <option value="">Auto (by routing table)</option>
          <option v-for="iface in pingRouterIfaces" :key="iface.name" :value="iface.name">{{ iface.label || iface.name }}{{ iface.addrs && iface.addrs.length ? ' (' + iface.addrs[0] + ')' : '' }}</option>
        </select>
      </div>

      <!-- Type -->
      <div style="margin-bottom:16px;">
        <label style="display:block; font-size:0.75rem; font-weight:500; margin-bottom:8px;"
          :style="{ color: theme==='dark'?'#a3a3a3':'#6b7280' }">Mode</label>
        <div style="display:flex; flex-wrap:wrap; gap:16px;">
          <label v-for="t in [{v:'udp',l:'UDP'},{v:'icmp',l:'ICMP'},{v:'tcp',l:'TCP'},{v:'mtr',l:'MTR'}]" :key="t.v"
            style="display:flex; align-items:center; gap:6px; cursor:pointer; font-size:0.875rem;"
            :style="{ color: theme==='dark'?'#d4d4d4':'#374151' }">
            <input type="radio" v-model="traceType" :value="t.v" style="cursor:pointer;" />
            {{ t.l }}
          </label>
        </div>
      </div>

      <!-- Action buttons -->
      <div class="diag-utility-actions" style="display:flex; gap:8px;">
        <button @click="$emit('start-trace')" :disabled="traceRunning || !traceHost.trim()"
          class="ui-standard-action text-sm text-white rounded"
          style="border:none; cursor:pointer; font-weight:500;"
          :style="{ background: traceRunning || !traceHost.trim() ? '#6b7280' : '#2563eb', cursor: traceRunning || !traceHost.trim() ? 'not-allowed' : 'pointer' }">
          {{ traceRunning ? 'Tracing…' : traceType === 'mtr' ? 'Run MTR' : 'Traceroute' }}
        </button>
        <button v-if="traceRunning" @click="$emit('stop-trace')"
          class="text-sm rounded"
          style="padding:7px 16px; border:none; cursor:pointer; font-weight:500; background:#ef4444; color:#fff;">
          Stop
        </button>
      </div>

    </div>

    </div><!-- /utility cards row -->

    <!-- Shared terminal — full width, used by all utilities -->
    <div v-if="terminalLines.length || pingRunning || traceRunning">
      <div style="display:flex; justify-content:flex-end; margin-bottom:4px;">
        <button v-if="!pingRunning && !traceRunning" @click="$emit('clear-output')"
          class="text-sm rounded"
          style="padding:4px 12px; border:none; cursor:pointer; font-weight:500;"
          :style="{ background: theme==='dark'?'#404040':'var(--light-divider, #e5e7eb)', color: theme==='dark'?'#d4d4d4':'#374151' }">
          Clear
        </button>
      </div>
      <pre ref="terminal" class="diag-utility-terminal ping-terminal rounded"
        style="background:#111; color:#22c55e; font-family:'Courier New',Courier,monospace; font-size:0.8rem; line-height:1.5; padding:16px; min-height:80px; max-height:480px; overflow-y:auto; white-space:pre-wrap; word-break:break-all; border:1px solid #333;">{{ terminalLines.join('\n') }}<span v-if="pingRunning || traceRunning" style="animation:blink 1s step-end infinite;">▋</span></pre>
    </div>

  </div>

</div>
</template>
