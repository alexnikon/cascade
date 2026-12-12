<script setup>
defineOptions({ compatConfig: { MODE: 3 } });
defineProps([
  'peer', 'downloadPeerConfig', 'openPeerEdit', 'uiTrafficStats', 'resetPeerTraffic',
  'peerTrafficResetInFlight', 'disablePeer', 'enablePeer',
]);
const peerDelete = defineModel('peerDelete');
</script>

<template>
<div class="peer-card-controls flex items-center justify-end">
  <div class="peer-row-controls text-gray-400 dark:text-neutral-400">
    <div class="peer-action-group">
      <!-- Download Config -->
      <button :disabled="!peer.downloadableConfig"
        @click="peer.downloadableConfig && downloadPeerConfig(peer)"
        class="peer-action-button"
        :class="{ 'is-disabled': !peer.downloadableConfig }"
        :title="!peer.downloadableConfig ? 'No private key' : 'Download config'">
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
        </svg>
      </button>

      <!-- Edit -->
      <button @click="openPeerEdit(peer)" :title="'Edit ' + (peer.peerType === 'interconnect' ? 'peer' : 'client')"
        class="peer-action-button">
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
        </svg>
      </button>

      <!-- Reset traffic -->
      <button @click="resetPeerTraffic(peer)"
        title="Reset trafic" aria-label="Reset trafic" :disabled="peerTrafficResetInFlight"
        class="peer-action-button" :class="{ 'is-disabled': peerTrafficResetInFlight }">
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 11a9 9 0 119 10M3 11V4m0 7h7" />
        </svg>
      </button>

      <!-- Delete -->
      <button @click="peerDelete = peer" :title="'Delete ' + (peer.peerType === 'interconnect' ? 'peer' : 'client')"
        class="button-danger icon-delete peer-action-button">
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
        </svg>
      </button>
    </div>

    <!-- Enable/Disable -->
    <div @click="disablePeer(peer)" v-if="peer.enabled === true" :title="'Disable ' + (peer.peerType === 'interconnect' ? 'peer' : 'client')"
      class="peer-enable-switch inline-block align-middle rounded-full w-10 h-6 cursor-pointer transition-all" style="background:#16a34a;">
      <div class="rounded-full w-4 h-4 m-1 ml-5 bg-white"></div>
    </div>
    <div @click="enablePeer(peer)" v-if="peer.enabled === false" :title="'Enable ' + (peer.peerType === 'interconnect' ? 'peer' : 'client')"
      class="peer-enable-switch inline-block align-middle rounded-full w-10 h-6 bg-gray-200 dark:bg-neutral-400 cursor-pointer hover:bg-gray-300 dark:hover:bg-neutral-500 transition-all">
      <div class="rounded-full w-4 h-4 m-1 bg-white"></div>
    </div>
  </div>
</div>
</template>
