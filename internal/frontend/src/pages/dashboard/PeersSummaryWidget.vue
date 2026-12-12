<script setup>
defineOptions({ compatConfig: { MODE: 3 } });
defineProps({ peers: Array, interfaceCount: Number });

function connectedCount(peers) {
  const cutoff = Date.now() - 3 * 60 * 1000;
  return peers.filter(peer => peer.latestHandshakeAt && new Date(peer.latestHandshakeAt).getTime() > cutoff).length;
}
</script>

<template>
  <dl class="dashboard-summary">
    <div class="dashboard-summary-tile">
      <dt>Total Peers</dt>
      <dd class="text-2xl font-bold dark:text-neutral-100">{{ peers.length }}</dd>
    </div>
    <div class="dashboard-summary-tile">
      <dt>Connected</dt>
      <dd class="text-2xl font-bold text-green-600 dark:text-green-400">{{ connectedCount(peers) }}</dd>
    </div>
    <div class="dashboard-summary-tile">
      <dt>Interfaces</dt>
      <dd class="text-2xl font-bold dark:text-neutral-100">{{ interfaceCount }}</dd>
    </div>
  </dl>
</template>
