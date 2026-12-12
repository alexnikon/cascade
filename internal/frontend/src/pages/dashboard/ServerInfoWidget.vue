<script setup>
defineProps({ info: Object, formatBytes: Function });

defineOptions({ compatConfig: { MODE: 3 } });
</script>

<template>
  <div v-if="info" style="display:flex; flex-direction:column; gap:8px;">
    <div class="flex items-center justify-between text-sm">
      <span class="text-gray-500 dark:text-neutral-400">Hostname</span>
      <span class="font-mono font-medium dark:text-neutral-200">{{ info.hostname }}</span>
    </div>
    <div class="flex items-center justify-between text-sm">
      <span class="text-gray-500 dark:text-neutral-400">Uptime</span>
      <span class="font-medium dark:text-neutral-200">{{ info.uptime }}</span>
    </div>
    <div class="flex items-center justify-between text-sm">
      <span class="text-gray-500 dark:text-neutral-400">Load avg</span>
      <span class="font-mono dark:text-neutral-200">{{ info.load1 }} / {{ info.load5 }} / {{ info.load15 }}</span>
    </div>
    <div style="margin-top:4px;">
      <div class="flex items-center justify-between text-sm mb-1">
        <span class="text-gray-500 dark:text-neutral-400">Memory</span>
        <span class="dark:text-neutral-200">{{ formatBytes(info.memUsed * 1024) }} / {{ formatBytes(info.memTotal * 1024) }} ({{ info.memPct }}%)</span>
      </div>
      <div class="dash-memory-track" style="height:6px; border-radius:3px; overflow:hidden;">
        <div :style="{ width: info.memPct + '%', background: info.memPct > 85 ? '#ef4444' : info.memPct > 65 ? '#eab308' : '#22c55e', height: '100%', borderRadius: '3px', transition: 'width 0.4s' }"></div>
      </div>
    </div>
  </div>
  <div v-else class="text-sm text-gray-400 dark:text-neutral-500">Loading…</div>
</template>
