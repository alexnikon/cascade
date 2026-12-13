<script setup>
import PeerRowControls from './interfaces/PeerRowControls.vue';

defineProps([
  'activeInterfaceId', 'allPeers', 'allPeersError', 'allPeersLoaded', 'allPeersLoading',
  'backupInterface', 'bytes', 'currentInterface', 'dateTime', 'deleteTunnelInterface', 'disablePeer',
  'downloadPeerConfig', 'enablePeer', 'expiredDateFormat', 'exportMyInterfaceParams', 'formatBitRate',
  'importClientConfigsLoading', 'importInterconnectPeerJSON', 'interfacesError', 'interfacesLoaded',
  'interfacesLoading', 'loadingInterfaceId', 'onImportClientConfigsSelected', 'openExportInterface',
  'openInterfaceEdit', 'openPeerEdit', 'openQuickPeerCreate', 'peerGroupName', 'peerPublicIP',
  'peerTrafficResetInFlight', 'relativeTime', 'resetPeerTraffic', 'restartTunnelInterface',
  'restoreInterface', 'selectedInterfacePeers', 'selectedPeersError', 'selectedPeersLoaded',
  'selectedPeersLoading', 'startTunnelInterface', 'stopTunnelInterface', 'tunnelInterfaces',
  'uiTrafficStats', 'updatePeerAddress',
]);
const peerDelete = defineModel('peerDelete');
const peerEditAddress = defineModel('peerEditAddress');
const peerEditAddressId = defineModel('peerEditAddressId');
</script>

<template>
        <div>

          <!-- Tab bar: "All" dashboard tab + interface tabs -->

          <!-- Dashboard view (no interface tab selected) -->
          <div v-if="!activeInterfaceId">
            <div v-if="interfacesLoading && !interfacesLoaded"
              class="text-center text-gray-500 dark:text-neutral-400" style="padding: 60px 0;">
              <p class="text-lg">Loading interfaces…</p>
            </div>
            <div v-else-if="interfacesError && !interfacesLoaded"
              class="text-center text-red-600 dark:text-red-400" style="padding: 60px 0;">
              <p class="text-lg">Unable to load interfaces. Please try again.</p>
            </div>
            <!-- No interfaces at all -->
            <div v-else-if="interfacesLoaded && tunnelInterfaces.length === 0"
              class="text-center text-gray-500 dark:text-neutral-400" style="padding: 60px 0;">
              <p class="text-lg">No interfaces yet. Click <strong>+</strong> to create one.</p>
            </div>
            <!-- Interfaces exist: show all peers from all interfaces -->
            <div v-else>
              <div v-if="allPeersLoading && !allPeersLoaded"
                class="text-center text-gray-500 dark:text-neutral-400" style="padding: 60px 0;">
                <p>Loading peers…</p>
              </div>
              <div v-else-if="allPeersError && !allPeersLoaded"
                class="text-center text-red-600 dark:text-red-400" style="padding: 60px 0;">
                <p>Unable to load peers. Please try again.</p>
              </div>
              <div v-else-if="allPeersLoaded && allPeers.length === 0"
                class="text-center text-gray-500 dark:text-neutral-400" style="padding: 60px 0;">
                <p>No clients or peers across all interfaces.</p>
              </div>
              <div v-else class="content-panel shadow-md rounded-lg bg-white dark:bg-neutral-700 overflow-hidden">
                <div v-for="peer in allPeers" :key="peer.id + '/' + peer.interfaceId"
                  class="relative overflow-hidden border-b last:border-b-0 border-gray-100 dark:border-neutral-600 border-solid">

                  <div class="peer-card-layout relative py-3 md:py-5 px-3 z-10 flex flex-col sm:flex-row justify-between gap-3">
                    <div class="flex gap-3 md:gap-4 w-full items-center">

                      <!-- Name & Info -->
                      <div class="peer-card-details flex flex-col xxs:flex-row w-full gap-2">
                        <div class="flex flex-col flex-grow gap-1">
                          <div class="text-gray-700 dark:text-neutral-200 group text-sm md:text-base"
                            :title="peer.createdAt ? 'Created: ' + dateTime(new Date(peer.createdAt)) : ''">
                            <span class="peer-online-indicator"
                              :style="{ background: peer.enabled === true && peer.latestHandshakeAt && ((new Date() - new Date(peer.latestHandshakeAt)) < 1000 * 60 * 10) ? '#22c55e' : '#9ca3af' }"
                              :title="peer.enabled === false ? 'Disabled' : (peer.latestHandshakeAt && ((new Date() - new Date(peer.latestHandshakeAt)) < 1000 * 60 * 10) ? 'Recently connected' : (peer.latestHandshakeAt ? 'Inactive' : 'Never connected'))"></span>
                            <span>{{peer.name}}</span>
                            <!-- Interface name badge -->
                            <span class="ui-badge" style="margin-left:6px;font-size:0.65rem;padding:1px 6px;background:var(--badge-neutral-bg);color:var(--badge-neutral-text);border-radius:4px;font-weight:600;vertical-align:middle;display:inline-block;letter-spacing:0.02em;">
                              {{peer.interfaceName}}
                            </span>
                            <!-- S2S badge -->
                            <span class="ui-badge" v-if="peer.peerType === 'interconnect'"
                              style="margin-left:4px;font-size:0.65rem;padding:1px 6px;background:var(--badge-blue-bg);color:var(--badge-blue-text);border-radius:4px;font-weight:600;vertical-align:middle;display:inline-block;letter-spacing:0.02em;">
                              S2S
                            </span>
                            <!-- Client group badge -->
                            <span class="ui-badge" v-if="peer.peerType !== 'interconnect' && peerGroupName(peer.groupId)"
                              style="margin-left:4px;font-size:0.65rem;padding:1px 6px;background:var(--badge-purple-bg);color:var(--badge-purple-text);border-radius:4px;font-weight:600;vertical-align:middle;display:inline-block;letter-spacing:0.02em;"
                              :title="'Group: ' + peerGroupName(peer.groupId)">
                              {{peerGroupName(peer.groupId)}}
                            </span>
                            <span class="ui-badge" v-if="peer.peerType !== 'interconnect' && peer.rateDown > 0"
                              style="margin-left:4px;font-size:0.65rem;padding:1px 5px;border-radius:4px;font-weight:600;vertical-align:middle;display:inline-block;letter-spacing:0.02em;"
                              :style="{background:'var(--badge-red-bg)',color:'var(--badge-red-text)'}"
                              :title="'Download limit: ' + formatBitRate(peer.rateDown * 1000)">
                              ↓{{formatBitRate(peer.rateDown * 1000)}}
                            </span>
                            <span class="ui-badge" v-if="peer.peerType !== 'interconnect' && peer.rateUp > 0"
                              style="margin-left:4px;font-size:0.65rem;padding:1px 5px;border-radius:4px;font-weight:600;vertical-align:middle;display:inline-block;letter-spacing:0.02em;"
                              :style="{background:'var(--badge-green-bg)',color:'var(--badge-green-text)'}"
                              :title="'Upload limit: ' + formatBitRate(peer.rateUp * 1000)">
                              ↑{{formatBitRate(peer.rateUp * 1000)}}
                            </span>
                          </div>
                          <!-- Address + AllowedIPs -->
                          <div class="block md:inline-block pb-1 md:pb-0 text-gray-500 dark:text-neutral-400 text-xs">
                            <span v-if="peer.address">{{peer.address}}</span><span v-else>{{peer.allowedIPs}}</span><span v-if="peer.address && peer.allowedIPs !== peer.address" class="text-gray-400 dark:text-neutral-500"> · {{peer.allowedIPs}}</span>
                            <!-- Inline Transfer TX (speed uses kernel counter; total uses persisted totalTx) -->
                            <span v-if="!uiTrafficStats && peer.transferTxCurrent" class="whitespace-nowrap" :title="'Total download: ' + bytes(peer.totalTx)">
                              ·
                              <svg class="align-middle h-3 inline" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                                <path fill-rule="evenodd" d="M16.707 10.293a1 1 0 010 1.414l-6 6a1 1 0 01-1.414 0l-6-6a1 1 0 111.414-1.414L9 14.586V3a1 1 0 012 0v11.586l4.293-4.293a1 1 0 011.414 0z" clip-rule="evenodd" />
                              </svg>
                              {{formatBitRate(peer.transferTxCurrent * 8)}}
                            </span>
                            <!-- Inline Transfer RX -->
                            <span v-if="!uiTrafficStats && peer.transferRxCurrent" class="whitespace-nowrap" :title="'Total upload: ' + bytes(peer.totalRx)">
                              ·
                              <svg class="align-middle h-3 inline" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                                <path fill-rule="evenodd" d="M3.293 9.707a1 1 0 010-1.414l6-6a1 1 0 011.414 0l6 6a1 1 0 01-1.414 1.414L11 5.414V17a1 1 0 11-2 0V5.414L4.707 9.707a1 1 0 01-1.414 0z" clip-rule="evenodd" />
                              </svg>
                              {{formatBitRate(peer.transferRxCurrent * 8)}}
                            </span>
                            <!-- Last seen -->
                            <span class="text-gray-400 dark:text-neutral-500 whitespace-nowrap"
                              :class="{ 'peer-handshake-spacing': uiTrafficStats }"
                              :title="peer.latestHandshakeAt ? 'Last seen: ' + dateTime(new Date(peer.latestHandshakeAt)) : 'Never connected'">
                              {{!uiTrafficStats ? " · " : ""}}{{peer.latestHandshakeAt ? relativeTime(new Date(peer.latestHandshakeAt)) : 'Never'}}
                            </span>
                            <!-- Runtime endpoint: full IP:port for interconnect, IP only for client -->
                            <span v-if="peer.runtimeEndpoint"
                              class="text-gray-400 dark:text-neutral-500 whitespace-nowrap"
                              :title="peer.peerType === 'interconnect' ? 'Connected from: ' + peer.runtimeEndpoint : 'Public IP: ' + peerPublicIP(peer.runtimeEndpoint)">
                              · {{peer.peerType === 'interconnect' ? peer.runtimeEndpoint : peerPublicIP(peer.runtimeEndpoint)}}
                            </span>
                          </div>
                        </div>

                        <!-- Traffic stats (side panel) -->
                        <div v-if="uiTrafficStats"
                          class="peer-card-traffic flex gap-2 items-center shrink-0 text-gray-400 dark:text-neutral-400 text-xs mt-px justify-end">
                          <div class="min-w-20 md:min-w-24" v-if="peer.transferTx || peer.totalTx">
                            <span class="flex gap-1" :title="'Total download: ' + bytes(peer.totalTx)">
                              <svg class="align-middle h-3 inline mt-0.5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                                <path fill-rule="evenodd" d="M16.707 10.293a1 1 0 010 1.414l-6 6a1 1 0 01-1.414 0l-6-6a1 1 0 111.414-1.414L9 14.586V3a1 1 0 012 0v11.586l4.293-4.293a1 1 0 011.414 0z" clip-rule="evenodd" />
                              </svg>
                              <div>
                                <span class="text-gray-700 dark:text-neutral-200">{{formatBitRate(peer.transferTxCurrent * 8)}}</span>
                                <br><span class="font-regular" style="font-size:0.85em">{{bytes(peer.totalTx)}}</span>
                              </div>
                            </span>
                          </div>
                          <div class="min-w-20 md:min-w-24" v-if="peer.transferRx || peer.totalRx">
                            <span class="flex gap-1" :title="'Total upload: ' + bytes(peer.totalRx)">
                              <svg class="align-middle h-3 inline mt-0.5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                                <path fill-rule="evenodd" d="M3.293 9.707a1 1 0 010-1.414l6-6a1 1 0 011.414 0l6 6a1 1 0 01-1.414 1.414L11 5.414V17a1 1 0 11-2 0V5.414L4.707 9.707a1 1 0 01-1.414 0z" clip-rule="evenodd" />
                              </svg>
                              <div>
                                <span class="text-gray-700 dark:text-neutral-200">{{formatBitRate(peer.transferRxCurrent * 8)}}</span>
                                <br><span class="font-regular" style="font-size:0.85em">{{bytes(peer.totalRx)}}</span>
                              </div>
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>


                    <PeerRowControls v-model:peer-delete="peerDelete" :peer="peer"
                      :download-peer-config="downloadPeerConfig" :open-peer-edit="openPeerEdit"
                      :ui-traffic-stats="uiTrafficStats" :reset-peer-traffic="resetPeerTraffic"
                      :peer-traffic-reset-in-flight="peerTrafficResetInFlight" :disable-peer="disablePeer" :enable-peer="enablePeer" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Per-interface view -->
          <div v-if="currentInterface">
            <!-- Interface info card -->
            <div class="content-panel shadow-md rounded-lg bg-white dark:bg-neutral-700 overflow-hidden mb-4">
              <div class="panel-header flex flex-row flex-wrap gap-3" style="padding: 16px 20px; border-bottom: 1px solid var(--list-separator);">
                <div class="flex-grow">
                  <h2 class="text-xl font-medium dark:text-neutral-200">
                    {{ currentInterface.name || currentInterface.id }}
                    <span class="text-sm text-gray-500 dark:text-neutral-400 font-normal">{{ currentInterface.id }}</span>
                  </h2>
                </div>
                <div class="flex gap-2">
                  <span v-if="currentInterface.enabled"
                    class="ui-badge px-3 py-1 text-xs font-medium bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200 rounded-lg">
                    Running
                  </span>
                  <span v-else
                    class="ui-badge px-3 py-1 text-xs font-medium bg-gray-100 text-gray-600 dark:bg-neutral-600 dark:text-neutral-300 rounded-lg">
                    Stopped
                  </span>
                </div>
              </div>
              <div style="padding: 16px 20px;">
                <div class="flex flex-wrap gap-3 text-sm mb-4">
                  <div>
                    <span class="text-gray-500 dark:text-neutral-400">Protocol:</span>
					<span class="font-medium dark:text-neutral-200 ml-1">{{ currentInterface.protocol === 'amneziawg-3.1' ? 'AWG 3.1' : (currentInterface.protocol === 'amneziawg-2.0' ? 'AWG 2.0' : 'WireGuard') }}</span>
                  </div>
                  <div v-if="currentInterface.address">
                    <span class="text-gray-500 dark:text-neutral-400">Address:</span>
                    <span class="font-medium dark:text-neutral-200 ml-1">{{ currentInterface.address }}</span>
                  </div>
                  <div v-if="currentInterface.listenPort">
                    <span class="text-gray-500 dark:text-neutral-400">Port:</span>
                    <span class="font-medium dark:text-neutral-200 ml-1">{{ currentInterface.listenPort }}</span>
                  </div>
                  <div>
                    <span class="text-gray-500 dark:text-neutral-400">{{ currentInterface && currentInterface.disableRoutes ? 'Peers:' : 'Clients:' }}</span>
                    <span class="font-medium dark:text-neutral-200 ml-1">{{ currentInterface.peerCount || 0 }}</span>
                  </div>
                  <div v-if="currentInterface.publicKey">
                    <span class="text-gray-500 dark:text-neutral-400">Public Key:</span>
                    <span class="font-medium dark:text-neutral-200 ml-1 font-mono text-xs">{{ currentInterface.publicKey.substring(0, 20) }}…</span>
                  </div>
                  <div v-if="currentInterface.mtu > 0 || currentInterface.kernelMtu > 0">
                    <span class="text-gray-500 dark:text-neutral-400">MTU:</span>
                    <span class="font-medium dark:text-neutral-200 ml-1">
                      <span v-if="currentInterface.mtu > 0">{{ currentInterface.mtu }}</span>
                      <span v-else class="text-gray-400 dark:text-neutral-500">auto</span>
                      <span v-if="currentInterface.mtu === 0 && currentInterface.kernelMtu > 0" class="text-gray-400 dark:text-neutral-500 text-xs ml-1">({{ currentInterface.kernelMtu }})</span>
                    </span>
                  </div>
                  <div v-if="currentInterface.disableRoutes">
                    <span class="ui-badge px-2 py-0.5 text-xs bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200 rounded">Table = off</span>
                  </div>
                </div>
                <div class="flex flex-wrap gap-2">
                  <button v-if="!currentInterface.enabled" @click="startTunnelInterface(currentInterface)"
                    :disabled="loadingInterfaceId === currentInterface.id"
                    class="px-3 py-1 text-sm bg-green-600 text-white rounded transition">
                    {{ loadingInterfaceId === currentInterface.id ? 'Starting…' : 'Start' }}
                  </button>
                  <button v-if="currentInterface.enabled" @click="stopTunnelInterface(currentInterface)"
                    :disabled="loadingInterfaceId === currentInterface.id"
                    class="px-3 py-1 text-sm bg-gray-200 dark:bg-neutral-600 text-gray-700 dark:text-neutral-200 rounded transition">
                    {{ loadingInterfaceId === currentInterface.id ? 'Stopping…' : 'Stop' }}
                  </button>
                  <button v-if="currentInterface.enabled" @click="restartTunnelInterface(currentInterface)"
                    :disabled="loadingInterfaceId === currentInterface.id"
                    class="px-3 py-1 text-sm bg-blue-600 text-white rounded transition">
                    {{ loadingInterfaceId === currentInterface.id ? 'Restarting…' : 'Restart' }}
                  </button>
                  <!-- Edit Interface -->
                  <button @click="openInterfaceEdit(currentInterface)"
                    class="px-3 py-1 text-sm text-purple-600 dark:text-purple-400 rounded transition"
                    style="border: 1px solid currentColor;"
                    title="Edit interface settings (name, address, port, obfuscation profile)">
                    Edit
                  </button>
                  <!-- Export Interface -->
                  <button @click="openExportInterface(currentInterface)"
                    class="px-3 py-1 text-sm rounded transition"
                    style="border:1px solid #059669; color:#059669;"
                    title="Export interface config + peers as a Cascade backup file">
                    Export
                  </button>
                  <button @click="deleteTunnelInterface(currentInterface)"
                    class="button-danger px-3 py-1 text-sm rounded transition"
                    style="border: 1px solid currentColor;">
                    Delete
                  </button>
                  <!-- Export My Params: download JSON and provide it to the remote side -->
                  <button v-if="currentInterface.disableRoutes && !currentInterface.uplink"
                    @click="exportMyInterfaceParams(currentInterface)"
                    class="px-3 py-1 text-sm text-blue-600 dark:text-blue-400 rounded transition"
                    style="border: 1px solid currentColor;"
                    title="Export this interface's public key + endpoint as JSON — send to remote side so they can Import JSON and create a peer for us">
                    Export My Params
                  </button>
                  <button v-if="currentInterface.disableRoutes && !currentInterface.uplink"
                    @click="importInterconnectPeerJSON()"
                    class="px-3 py-1 text-sm text-blue-600 dark:text-blue-400 rounded transition"
                    style="border: 1px solid currentColor;"
                    title="Import interconnect peer from JSON (exported by remote side)">
                    Import JSON
                  </button>
                </div>
              </div>
            </div>

            <!-- Peers section -->
            <div class="content-panel shadow-md rounded-lg bg-white dark:bg-neutral-700 overflow-hidden">
              <div class="panel-header flex flex-row flex-auto items-center p-3 px-5" style="border-bottom: 1px solid var(--list-separator);">
                <div class="flex-grow">
                  <p class="text-2xl font-medium dark:text-neutral-200">{{ currentInterface && currentInterface.disableRoutes ? 'Peers' : 'Clients' }}</p>
                </div>
                <div class="interface-peer-actions flex md:block md:flex-shrink-0">
                  <!-- Backup -->
                  <button @click="backupInterface()" title="Backup interface"
                    class="interface-peer-action text-gray-700 dark:text-neutral-200 py-2 px-4 md:rounded inline-flex items-center transition">
                    <svg class="w-4 md:mr-2" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M5.25 14.25h13.5m-13.5 0a3 3 0 0 1-3-3m3 3a3 3 0 1 0 0 6h13.5a3 3 0 1 0 0-6m-16.5-3a3 3 0 0 1 3-3h13.5a3 3 0 0 1 3 3m-19.5 0a4.5 4.5 0 0 1 .9-2.7L5.737 5.1a3.375 3.375 0 0 1 2.7-1.35h7.126c1.062 0 2.062.5 2.7 1.35l2.587 3.45a4.5 4.5 0 0 1 .9 2.7m0 0a3 3 0 0 1-3 3m0 3h.008v.008h-.008v-.008Zm0-6h.008v.008h-.008v-.008Zm-3 6h.008v.008h-.008v-.008Zm0-6h.008v.008h-.008v-.008Z"></path>
                    </svg>
                    <span class="max-md:hidden text-sm">Backup</span>
                  </button>
                  <!-- Restore -->
                  <label title="Restore interface" role="button" tabindex="0" aria-label="Restore interface"
                    @keydown.enter.prevent="$refs.restoreInterfaceInput.click()"
                    @keydown.space.prevent="$refs.restoreInterfaceInput.click()"
                    class="interface-peer-action text-gray-700 dark:text-neutral-200 py-2 px-4 md:rounded inline-flex items-center transition">
                    <svg class="w-4 md:mr-2" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99"></path>
                    </svg>
                    <span class="max-md:hidden text-sm">Restore</span>
                    <input ref="restoreInterfaceInput" type="file" accept=".json" @change="restoreInterface" class="hidden"/>
                  </label>
                  <!-- Import client configs (restore private keys for imported peers) -->
                  <button @click="$refs.importClientConfigsInput.click()" title="Import client .conf files to restore download for imported peers"
                    :style="importClientConfigsLoading ? 'opacity:0.6; pointer-events:none;' : ''"
                    class="interface-peer-action text-gray-700 dark:text-neutral-200 py-2 px-4 md:rounded inline-flex items-center transition">
                    <svg class="w-4 md:mr-2" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3"></path>
                    </svg>
                    <span class="max-md:hidden text-sm">{{ importClientConfigsLoading ? 'Importing…' : 'Import Configs' }}</span>
                    <input ref="importClientConfigsInput" type="file" accept=".conf" multiple
                      @change="onImportClientConfigsSelected" class="hidden"/>
                  </button>
                  <!-- New peer (quick create) -->
                  <button @click="openQuickPeerCreate"
                    class="interface-peer-action text-gray-700 dark:text-neutral-200 py-2 px-4 md:rounded inline-flex items-center transition">
                    <svg class="w-4 md:mr-2" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                    </svg>
                    <span class="max-md:hidden text-sm">New</span>
                  </button>
                </div>
              </div>

              <div v-if="selectedPeersLoading && !selectedPeersLoaded" class="text-center text-gray-500 dark:text-neutral-400" style="padding: 40px 0;">
                <p>Loading peers…</p>
              </div>
              <div v-else-if="selectedPeersError && !selectedPeersLoaded" class="text-center text-red-600 dark:text-red-400" style="padding: 40px 0;">
                <p>Unable to load peers. Please try again.</p>
              </div>
              <div v-else-if="selectedPeersLoaded && selectedInterfacePeers.length === 0" class="text-center text-gray-500 dark:text-neutral-400" style="padding: 40px 0;">
                <p>No {{ currentInterface && currentInterface.disableRoutes ? 'peers' : 'clients' }} yet. Click <strong>New</strong> to create one.</p>
              </div>

              <!-- Peer cards (admin-tunnel style) -->
              <div v-for="peer in selectedInterfacePeers" :key="peer.id"
                class="relative overflow-hidden border-b last:border-b-0 border-gray-100 dark:border-neutral-600 border-solid">

                <div class="peer-card-layout relative py-3 md:py-5 px-3 z-10 flex flex-col sm:flex-row justify-between gap-3">
                  <div class="flex gap-3 md:gap-4 w-full items-center">

                    <!-- Name & Info -->
                    <div class="peer-card-details flex flex-col xxs:flex-row w-full gap-2">
                      <!-- Name -->
                      <div class="flex flex-col flex-grow gap-1">
                        <div class="text-gray-700 dark:text-neutral-200 group text-sm md:text-base"
                          :title="peer.createdAt ? 'Created: ' + dateTime(new Date(peer.createdAt)) : ''">
                          <span class="peer-online-indicator"
                            :style="{ background: peer.enabled === true && peer.latestHandshakeAt && ((new Date() - new Date(peer.latestHandshakeAt)) < 1000 * 60 * 10) ? '#22c55e' : '#9ca3af' }"
                            :title="peer.enabled === false ? 'Disabled' : (peer.latestHandshakeAt && ((new Date() - new Date(peer.latestHandshakeAt)) < 1000 * 60 * 10) ? 'Recently connected' : (peer.latestHandshakeAt ? 'Inactive' : 'Never connected'))"></span>
                          <span>{{peer.name}}</span>
                          <span class="ui-badge" v-if="peer.peerType === 'interconnect'"
                            style="margin-left:6px;font-size:0.65rem;padding:1px 6px;background:var(--badge-blue-bg);color:var(--badge-blue-text);border-radius:4px;font-weight:600;vertical-align:middle;display:inline-block;letter-spacing:0.02em;">
                            S2S
                          </span>
                          <!-- Client group badge -->
                          <span class="ui-badge" v-if="peer.peerType !== 'interconnect' && peerGroupName(peer.groupId)"
                            style="margin-left:4px;font-size:0.65rem;padding:1px 6px;background:var(--badge-purple-bg);color:var(--badge-purple-text);border-radius:4px;font-weight:600;vertical-align:middle;display:inline-block;letter-spacing:0.02em;"
                            :title="'Group: ' + peerGroupName(peer.groupId)">
                            {{peerGroupName(peer.groupId)}}
                          </span>
                          <span class="ui-badge" v-if="peer.peerType !== 'interconnect' && peer.rateDown > 0"
                            style="margin-left:6px;font-size:0.65rem;padding:1px 5px;border-radius:4px;font-weight:600;vertical-align:middle;display:inline-block;letter-spacing:0.02em;"
                            :style="{background:'var(--badge-red-bg)',color:'var(--badge-red-text)'}"
                            :title="'Download limit: ' + formatBitRate(peer.rateDown * 1000)">
                            ↓{{formatBitRate(peer.rateDown * 1000)}}
                          </span>
                          <span class="ui-badge" v-if="peer.peerType !== 'interconnect' && peer.rateUp > 0"
                            style="margin-left:4px;font-size:0.65rem;padding:1px 5px;border-radius:4px;font-weight:600;vertical-align:middle;display:inline-block;letter-spacing:0.02em;"
                            :style="{background:'var(--badge-green-bg)',color:'var(--badge-green-text)'}"
                            :title="'Upload limit: ' + formatBitRate(peer.rateUp * 1000)">
                            ↑{{formatBitRate(peer.rateUp * 1000)}}
                          </span>
                        </div>
                        <!-- Address (AllowedIPs) -->
                        <div class="block md:inline-block pb-1 md:pb-0 text-gray-500 dark:text-neutral-400 text-xs">
                          <span class="group">
                            <input v-show="peerEditAddressId === peer.id" v-model="peerEditAddress"
                              v-on:keyup.enter="updatePeerAddress(peer, peerEditAddress); peerEditAddress = null; peerEditAddressId = null;"
                              v-on:keyup.escape="peerEditAddress = null; peerEditAddressId = null;"
                              :ref="'peer-' + peer.id + '-address'"
                              class="rounded border-2 dark:bg-neutral-700 border-gray-100 dark:border-neutral-600 focus:border-gray-200 dark:focus:border-neutral-500 outline-hidden w-20 text-black dark:text-neutral-300 dark:placeholder:text-neutral-500" />
                            <span v-show="peerEditAddressId !== peer.id" class="inline-block">
                              <span v-if="peer.address">{{peer.address}}</span><span v-else>{{peer.allowedIPs}}</span><span v-if="peer.address && peer.allowedIPs !== peer.address" class="text-gray-400 dark:text-neutral-500"> · {{peer.allowedIPs}}</span>
                            </span>
                            <span v-show="peerEditAddressId !== peer.id"
                              @click="peerEditAddress = peer.allowedIPs; peerEditAddressId = peer.id; $nextTick(() => $refs['peer-' + peer.id + '-address']?.[0]?.select());"
                              class="cursor-pointer opacity-0 group-hover:opacity-100 transition-opacity">
                              <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 inline align-middle opacity-25 hover:opacity-100" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                              </svg>
                            </span>
                          </span>
                          <!-- Inline Transfer TX -->
                          <span v-if="!uiTrafficStats && peer.transferTx" class="whitespace-nowrap" :title="'Total download: ' + bytes(peer.totalTx)">
                            ·
                            <svg class="align-middle h-3 inline" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                              <path fill-rule="evenodd" d="M16.707 10.293a1 1 0 010 1.414l-6 6a1 1 0 01-1.414 0l-6-6a1 1 0 111.414-1.414L9 14.586V3a1 1 0 012 0v11.586l4.293-4.293a1 1 0 011.414 0z" clip-rule="evenodd" />
                            </svg>
                            {{formatBitRate(peer.transferTxCurrent * 8)}}
                          </span>
                          <!-- Inline Transfer RX -->
                          <span v-if="!uiTrafficStats && peer.transferRx" class="whitespace-nowrap" :title="'Total upload: ' + bytes(peer.totalRx)">
                            ·
                            <svg class="align-middle h-3 inline" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                              <path fill-rule="evenodd" d="M3.293 9.707a1 1 0 010-1.414l6-6a1 1 0 011.414 0l6 6a1 1 0 01-1.414 1.414L11 5.414V17a1 1 0 11-2 0V5.414L4.707 9.707a1 1 0 01-1.414 0z" clip-rule="evenodd" />
                            </svg>
                            {{formatBitRate(peer.transferRxCurrent * 8)}}
                          </span>
                          <!-- Last seen -->
                          <span class="text-gray-400 dark:text-neutral-500 whitespace-nowrap"
                            :class="{ 'peer-handshake-spacing': uiTrafficStats }"
                            :title="peer.latestHandshakeAt ? 'Last seen: ' + dateTime(new Date(peer.latestHandshakeAt)) : 'Never connected'">
                            {{!uiTrafficStats ? " · " : ""}}{{peer.latestHandshakeAt ? relativeTime(new Date(peer.latestHandshakeAt)) : 'Never'}}
                          </span>
                          <!-- Runtime endpoint: full IP:port for interconnect, IP only for client -->
                          <span v-if="peer.runtimeEndpoint"
                            class="text-gray-400 dark:text-neutral-500 whitespace-nowrap"
                            :title="peer.peerType === 'interconnect' ? 'Connected from: ' + peer.runtimeEndpoint : 'Public IP: ' + peerPublicIP(peer.runtimeEndpoint)">
                            · {{peer.peerType === 'interconnect' ? peer.runtimeEndpoint : peerPublicIP(peer.runtimeEndpoint)}}
                          </span>
                        </div>
                        <!-- Expire Date -->
                        <div class="block md:inline-block pb-1 md:pb-0 text-gray-500 dark:text-neutral-400 text-xs">
                          <span class="inline-block">{{expiredDateFormat(peer.expiredAt)}}</span>
                        </div>
                      </div>

                      <!-- Traffic stats (side panel) -->
                      <div v-if="uiTrafficStats"
                        class="peer-card-traffic flex gap-2 items-center shrink-0 text-gray-400 dark:text-neutral-400 text-xs mt-px justify-end">
                        <div class="min-w-20 md:min-w-24" v-if="peer.transferTx || peer.totalTx">
                          <span class="flex gap-1" :title="'Total download: ' + bytes(peer.totalTx)">
                            <svg class="align-middle h-3 inline mt-0.5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                              <path fill-rule="evenodd" d="M16.707 10.293a1 1 0 010 1.414l-6 6a1 1 0 01-1.414 0l-6-6a1 1 0 111.414-1.414L9 14.586V3a1 1 0 012 0v11.586l4.293-4.293a1 1 0 011.414 0z" clip-rule="evenodd" />
                            </svg>
                            <div>
                              <span class="text-gray-700 dark:text-neutral-200">{{formatBitRate(peer.transferTxCurrent * 8)}}</span>
                              <br><span class="font-regular" style="font-size:0.85em">{{bytes(peer.totalTx)}}</span>
                            </div>
                          </span>
                        </div>
                        <div class="min-w-20 md:min-w-24" v-if="peer.transferRx || peer.totalRx">
                          <span class="flex gap-1" :title="'Total upload: ' + bytes(peer.totalRx)">
                            <svg class="align-middle h-3 inline mt-0.5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                              <path fill-rule="evenodd" d="M3.293 9.707a1 1 0 010-1.414l6-6a1 1 0 011.414 0l6 6a1 1 0 01-1.414 1.414L11 5.414V17a1 1 0 11-2 0V5.414L4.707 9.707a1 1 0 01-1.414 0z" clip-rule="evenodd" />
                            </svg>
                            <div>
                              <span class="text-gray-700 dark:text-neutral-200">{{formatBitRate(peer.transferRxCurrent * 8)}}</span>
                              <br><span class="font-regular" style="font-size:0.85em">{{bytes(peer.totalRx)}}</span>
                            </div>
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>


                  <PeerRowControls v-model:peer-delete="peerDelete" :peer="peer"
                    :download-peer-config="downloadPeerConfig" :open-peer-edit="openPeerEdit"
                    :ui-traffic-stats="uiTrafficStats" :reset-peer-traffic="resetPeerTraffic"
                    :peer-traffic-reset-in-flight="peerTrafficResetInFlight" :disable-peer="disablePeer" :enable-peer="enablePeer" />
                </div>
              </div>
            </div>
          </div>
        </div>
</template>
