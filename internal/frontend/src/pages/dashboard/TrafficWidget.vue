<script setup>
import { computed } from 'vue';

defineOptions({ compatConfig: { MODE: 3 } });
const props = defineProps({ peers: Array, formatBytes: Function });

const totals = computed(() => {
  let rx = 0;
  let tx = 0;
  for (const peer of props.peers) {
    rx += peer.totalRx || 0;
    tx += peer.totalTx || 0;
  }
  return { rx, tx };
});
</script>

<template>
  <dl class="dashboard-summary dashboard-summary-traffic">
    <div class="dashboard-summary-tile">
      <dt>Total Received</dt>
      <dd class="text-xl font-bold text-red-600 dark:text-red-200">{{ formatBytes(totals.rx) }}</dd>
    </div>
    <div class="dashboard-summary-tile">
      <dt>Total Sent</dt>
      <dd class="text-xl font-bold text-green-700 dark:text-green-300">{{ formatBytes(totals.tx) }}</dd>
    </div>
  </dl>
</template>
