<script setup>
defineOptions({ compatConfig: { MODE: 3 } });
defineProps([
  'clientGroups', 'peerEditForm', 'peerInterfaceProtocol', 'peerMutationInFlight',
  'peerSupportsKeepaliveRange', 'savePeerEdit',
]);
const showPeerEditModal = defineModel('showPeerEditModal');
</script>

<template>
<div
  class="modal-overlay"
 >
  <div class="modal-panel modal-panel-md bg-white dark:bg-neutral-700">

    <!-- Header -->
    <div class="modal-header flex items-center justify-between">
      <div class="peer-edit-heading">
        <h3 class="text-base font-semibold dark:text-neutral-100">{{ peerEditForm._peer && peerEditForm._peer.peerType === 'interconnect' ? 'Edit Peer' : 'Edit Client' }}</h3>
        <p class="text-xs text-gray-500 dark:text-neutral-400" style="margin-top:2px;">
          {{ peerEditForm._peer.peerType === 'interconnect' ? 'S2S Interconnect' : 'Client' }}
          <span v-if="peerEditForm._peer.publicKey" class="peer-edit-public-key">{{ peerEditForm._peer.publicKey }}</span>
        </p>
      </div>

    </div>

    <!-- Body -->
    <div class="modal-body">

      <!-- Name -->
      <div>
        <label class="block text-sm font-medium mb-1 dark:text-neutral-200">Name</label>
        <input v-model="peerEditForm.name" type="text" :placeholder="peerEditForm._peer && peerEditForm._peer.peerType === 'interconnect' ? 'Peer name' : 'Client name'"
          class="w-full border border-gray-300 dark:border-neutral-500 dark:bg-neutral-600 dark:text-neutral-100 rounded px-3 py-2 text-sm"/>
      </div>

      <!-- Endpoint (interconnect only) -->
      <div v-if="peerEditForm._peer.peerType === 'interconnect'">
        <label class="block text-sm font-medium mb-1 dark:text-neutral-200">Endpoint</label>
        <input v-model="peerEditForm.endpoint" type="text" placeholder="IP:port (e.g. 1.2.3.4:51820)"
          class="w-full border border-gray-300 dark:border-neutral-500 dark:bg-neutral-600 dark:text-neutral-100 rounded px-3 py-2 text-sm font-mono"/>
        <p class="text-xs text-gray-400 dark:text-neutral-500" style="margin-top:4px;">
          Remote side address. Leave empty if the remote side initiates the connection.
        </p>
      </div>

      <!-- AllowedIPs (interconnect — editable) -->
      <div v-if="peerEditForm._peer.peerType === 'interconnect'">
        <label class="block text-sm font-medium mb-1 dark:text-neutral-200">Allowed IPs</label>
        <input v-model="peerEditForm.allowedIPs" type="text" placeholder="e.g. 10.100.1.1/32"
          class="w-full border border-gray-300 dark:border-neutral-500 dark:bg-neutral-600 dark:text-neutral-100 rounded px-3 py-2 text-sm font-mono"/>
        <p class="text-xs text-gray-400 dark:text-neutral-500" style="margin-top:4px;">
          CIDRs routed through this peer.
        </p>
      </div>

      <!-- AllowedIPs (client — read-only) -->
      <div v-if="peerEditForm._peer.peerType !== 'interconnect'">
        <label class="block text-sm font-medium mb-1 dark:text-neutral-200">Address <span class="text-gray-400 font-normal">(read-only)</span></label>
        <input :value="peerEditForm.allowedIPs" type="text" disabled
          class="w-full border border-gray-200 dark:border-neutral-600 dark:bg-neutral-700 dark:text-neutral-400 text-gray-400 rounded px-3 py-2 text-sm font-mono"/>
      </div>

      <!-- Client Allowed IPs (client only) -->
      <div v-if="peerEditForm._peer.peerType !== 'interconnect'">
        <label class="block text-sm font-medium mb-1 dark:text-neutral-200">Client Allowed IPs</label>
        <input v-model="peerEditForm.clientAllowedIPs" type="text" placeholder="e.g. 0.0.0.0/0, ::/0"
          class="w-full border border-gray-300 dark:border-neutral-500 dark:bg-neutral-600 dark:text-neutral-100 rounded px-3 py-2 text-sm font-mono"/>
        <p class="text-xs text-gray-400 dark:text-neutral-500" style="margin-top:4px;">
          Routes pushed to the client in its WireGuard config.
        </p>
      </div>

      <div v-if="peerEditForm._peer.peerType !== 'interconnect'">
        <label for="peer-edit-dns" class="block text-sm font-medium mb-1 dark:text-neutral-200">DNS Override (optional)</label>
        <input id="peer-edit-dns" v-model="peerEditForm.clientDNS" type="text" placeholder="e.g. 1.1.1.1, 8.8.8.8"
          class="w-full border border-gray-300 dark:border-neutral-500 dark:bg-neutral-600 dark:text-neutral-100 rounded px-3 py-2 text-sm font-mono">
        <p class="text-xs text-gray-400 dark:text-neutral-500 mt-1">Leave empty to use the interface DNS defaults.</p>
      </div>

      <!-- Bandwidth limits (client only) -->
      <div v-if="peerEditForm._peer.peerType !== 'interconnect'">
        <label class="block text-sm font-medium mb-1 dark:text-neutral-200">
          Bandwidth Limit
          <span class="text-gray-400 font-normal">(Mb/s, 0 = unlimited)</span>
        </label>
        <div style="display:flex; gap:8px; align-items:flex-end;">
          <div style="flex:1;">
            <label class="block text-xs mb-1" style="color:#dc2626;">↓ Download</label>
            <input v-model.number="peerEditForm.rateDown" type="number" min="0" step="0.1" placeholder="0"
              class="w-full border border-gray-300 dark:border-neutral-500 dark:bg-neutral-600 dark:text-neutral-100 rounded px-3 py-2 text-sm"/>
          </div>
          <div style="flex:1;">
            <label class="block text-xs mb-1" style="color:#16a34a;">↑ Upload</label>
            <input v-model.number="peerEditForm.rateUp" type="number" min="0" step="0.1" placeholder="0"
              class="w-full border border-gray-300 dark:border-neutral-500 dark:bg-neutral-600 dark:text-neutral-100 rounded px-3 py-2 text-sm"/>
          </div>
        </div>
        <p class="text-xs text-gray-400 dark:text-neutral-500" style="margin-top:4px;">
          Examples: 10 = 10 Mb/s, 0.5 = 500 Kb/s. WireGuard overhead compensated automatically.
        </p>
      </div>

      <!-- Client Group (client only) -->
      <div v-if="peerEditForm._peer.peerType !== 'interconnect'">
        <label class="block text-sm font-medium mb-1 dark:text-neutral-200">Client Group</label>
        <select v-content-select v-model="peerEditForm.groupId"
          class="w-full border border-gray-300 dark:border-neutral-500 dark:bg-neutral-600 dark:text-neutral-100 rounded px-3 py-2 text-sm">
          <option v-for="g in clientGroups" :key="g.id" :value="g.id">{{ g.name }}</option>
        </select>
      </div>

      <!-- Expiry date (client peers only) -->
      <div v-if="peerEditForm._peer && peerEditForm._peer.peerType !== 'interconnect'">
        <label class="block text-sm font-medium mb-1 dark:text-neutral-200">
          Expiry date and time <span class="text-gray-400 font-normal">(optional — clear to remove)</span>
        </label>
        <div class="flex gap-2">
          <input v-model="peerEditForm.expiredAt" type="datetime-local" step="60"
            class="flex-1 border border-gray-300 dark:border-neutral-500 dark:bg-neutral-600 dark:text-neutral-100 rounded px-3 py-2 text-sm"/>
          <button v-if="peerEditForm.expiredAt" type="button" @click="peerEditForm.expiredAt = ''"
            class="px-3 text-xs border rounded dark:border-neutral-600 dark:text-neutral-300">Clear</button>
        </div>
      </div>

      <!-- Persistent Keepalive -->
      <div>
        <label for="peer-edit-persistent-keepalive" class="block text-sm font-medium mb-1 dark:text-neutral-200">Persistent Keepalive <span class="text-gray-400 font-normal">(seconds, 0 = off)</span></label>
        <input id="peer-edit-persistent-keepalive" v-model="peerEditForm.persistentKeepalive" type="text"
          :inputmode="peerSupportsKeepaliveRange(peerEditForm._peer) ? 'text' : 'numeric'"
          :aria-describedby="peerSupportsKeepaliveRange(peerEditForm._peer) ? 'peer-edit-persistent-keepalive-help' : null"
          class="w-full border border-gray-300 dark:border-neutral-500 dark:bg-neutral-600 dark:text-neutral-100 rounded px-3 py-2 text-sm"/>
        <p v-if="peerSupportsKeepaliveRange(peerEditForm._peer)" id="peer-edit-persistent-keepalive-help"
          class="text-xs text-gray-500 dark:text-neutral-400 mt-1">Enter a fixed interval such as 25 or a range such as 5-25.</p>
      </div>
      <p v-if="peerEditForm._peer?.persistentKeepaliveV3 && peerInterfaceProtocol(peerEditForm._peer) === 'amneziawg-2.0' && !peerSupportsKeepaliveRange(peerEditForm._peer)"
        class="text-xs text-gray-500 dark:text-neutral-400">This server applies the fixed interval of {{ peerEditForm._peer.persistentKeepalive >= 0 && peerEditForm._peer.persistentKeepalive <= 65535 ? peerEditForm._peer.persistentKeepalive : 0 }} seconds. The saved range is available in client exports.</p>
      <div v-if="peerEditForm._peer && peerEditForm._peer.peerType !== 'interconnect' && peerInterfaceProtocol(peerEditForm._peer) === 'amneziawg-3.1'">
        <label for="peer-edit-keepalive-timeout" class="block text-sm font-medium mb-1 dark:text-neutral-200">Keepalive Timeout (seconds)</label>
        <input id="peer-edit-keepalive-timeout" v-model="peerEditForm.clientKeepaliveTimeout" type="text" placeholder="e.g. 5-15"
          class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
        <p class="mt-1 text-xs text-gray-500 dark:text-neutral-400">Leave blank to use the interface value in the client config.</p>
      </div>
    </div><!-- /modal-body -->

    <!-- Footer -->
    <div class="modal-footer">
      <button @click="showPeerEditModal = false"
        class="btn border border-gray-300 dark:border-neutral-500 dark:text-neutral-200 rounded text-sm modal-action modal-action-cancel">
        Cancel
      </button>
      <button @click="savePeerEdit()" :disabled="peerMutationInFlight"
        class="btn bg-purple-600 text-white rounded text-sm font-medium modal-action modal-action-save"
        style="background:#7c3aed;">
        Save
      </button>
    </div>

  </div>
</div>
</template>
