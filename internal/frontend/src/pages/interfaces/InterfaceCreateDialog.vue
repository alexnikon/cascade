<script setup>
defineOptions({ compatConfig: { MODE: 3 } });
defineProps([
  'createTunnelInterface', 'generateAndFillInterfaceParams', 'globalSettings', 'interfaceCreate',
  'interfaceDefaultsLoading', 'interfaceMutationInFlight', 'loadManualInterfaceDefaults',
  'onInterfaceTemplateSelect', 'openManualInterfaceCreate', 'quickCreateTunnelInterface', 'templates',
  'theme',
]);
const createMode = defineModel('createMode');
const showCreateAmneziaParams = defineModel('showCreateAmneziaParams');
const showInterfaceCreate = defineModel('showInterfaceCreate');
</script>

<template>
        <div v-if="showInterfaceCreate"
          class="modal-overlay"
         >

          <div class="bg-white dark:bg-neutral-700 flex flex-col modal-panel modal-panel-sm">
            <div class="modal-header dark:border-neutral-600">
              <h2 class="text-2xl font-medium dark:text-neutral-200">Create Interface</h2>
            </div>

            <div style="padding:16px 24px 24px; overflow-y:auto;">

              <!-- Quick / Manual mode toggle -->
              <div class="mb-4" style="display:flex; justify-content:center;">
                <div class="rounded-lg overflow-hidden dark:border-neutral-500" style="display:flex; width:fit-content; border-width:1px;">
                  <button @click="createMode='quick'"
                    :style="createMode==='quick'
                      ? 'padding:4px 20px; background:#7c3aed; color:#fff;'
                      : 'padding:4px 20px; color:#6b7280;'"
                    class="ui-tab-button text-sm font-medium transition dark:text-neutral-300">
                    Quick
                  </button>
                  <button @click="openManualInterfaceCreate()"
                    :style="createMode==='manual'
                      ? 'padding:4px 20px; background:#7c3aed; color:#fff;'
                      : (theme === 'dark' ? 'padding:4px 20px; color:#d4d4d4;' : 'padding:4px 20px; color:#6b7280;')"
                    class="ui-tab-button text-sm font-medium transition dark:text-neutral-300">
                    Manual
                  </button>
                </div>
              </div>

              <!-- ── QUICK form ───────────────────────────────────────── -->
              <div v-if="createMode==='quick'">
                <div class="mb-4 text-center">
                  <p class="text-sm text-gray-500 dark:text-neutral-400">
                    Creates a client interface instantly with auto-assigned address and port.
                  </p>
                </div>

                <div class="mb-4">
                  <label class="block text-sm font-medium dark:text-neutral-300 mb-1">Interface Name <span class="text-gray-400 dark:text-neutral-500 font-normal">(optional, defaults to ID)</span></label>
                  <input v-model="interfaceCreate.name"
                    type="text"
                    placeholder="e.g., Main VPN"
                    class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
                </div>

                <div class="mb-4">
                  <label class="block text-sm font-medium dark:text-neutral-300 mb-1">Protocol</label>
				  <select v-content-select v-model="interfaceCreate.protocol" @change="interfaceCreate.selectedTemplateId=''; interfaceCreate.protocol.startsWith('amneziawg-') && generateAndFillInterfaceParams()"
                    class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
                    <option value="wireguard-1.0">WireGuard</option>
                    <option value="amneziawg-2.0">AmneziaWG 2.0</option>
					<option value="amneziawg-3.1" :disabled="!globalSettings.awg3Supported">AmneziaWG 3.1</option>
                  </select>
                </div>

                <p class="text-xs text-gray-400 dark:text-neutral-500 text-center">
                  Address and port will be assigned automatically from the pool.<br>
				  AmneziaWG parameters use the matching protocol default template or a random profile.
                </p>
              </div>

              <!-- ── MANUAL form ─────────────────────────────────────── -->
              <div v-if="createMode==='manual'">
                <div class="mb-4">
                  <label class="block text-sm font-medium dark:text-neutral-300 mb-1">Interface Name <span class="text-gray-400 dark:text-neutral-500 font-normal">(optional, defaults to ID)</span></label>
                  <input v-model="interfaceCreate.name"
                    type="text"
                    placeholder="e.g., Main VPN Hub"
                    class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
                </div>

                <div class="mb-4">
                  <label class="block text-sm font-medium dark:text-neutral-300 mb-1">Protocol</label>
				  <select v-content-select v-model="interfaceCreate.protocol" @change="interfaceCreate.selectedTemplateId=''; loadManualInterfaceDefaults(true)"
                    class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
                    <option value="wireguard-1.0">WireGuard</option>
                    <option value="amneziawg-2.0">AmneziaWG 2.0</option>
					<option value="amneziawg-3.1" :disabled="!globalSettings.awg3Supported">AmneziaWG 3.1</option>
                  </select>
                </div>

                <div class="mb-4">
                  <label class="block text-sm font-medium dark:text-neutral-300 mb-1">
                    Tunnel Address <span class="text-red-500">*</span>
                  </label>
                  <input v-model="interfaceCreate.address"
                    type="text"
                    placeholder="e.g., 10.100.0.1/24"
                    class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
                  <p class="text-xs text-gray-400 dark:text-neutral-500 mt-1">Required. Used for peer IP allocation and NAT rules.</p>
                </div>

                <div class="mb-4">
                  <label class="block text-sm font-medium dark:text-neutral-300 mb-1">Listen Port (optional, auto-assigned)</label>
                  <input v-model="interfaceCreate.listenPort"
                    type="number"
                    placeholder="e.g., 51830"
                    class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
                </div>

                <!-- Disable Routes -->
                <div class="mb-4">
                  <label class="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" v-model="interfaceCreate.disableRoutes" class="w-4 h-4">
                    <span class="text-sm font-medium dark:text-neutral-300">Disable Routes (Table = off)</span>
                  </label>
                  <p class="text-xs text-gray-400 dark:text-neutral-500 mt-1" style="margin-left: 24px;">
                    Prevents WireGuard from adding automatic routes. Use when you manage routing yourself.
                  </p>
                </div>

                <div v-if="createMode === 'manual'" class="mb-4">
 <label class="flex items-center gap-2 text-sm dark:text-neutral-300">
 <input type="checkbox" v-model="interfaceCreate.domainAliasDNS"> Use Cascade DNS
 </label>
 <p class="text-xs text-gray-400 mt-1">Learn Domain Alias suffixes from DNS queries sent to the tunnel address. Secure DNS (DoH/DoT) bypasses this feature.</p>
 </div>
 <!-- DNS Override (optional) -->
                <div v-if="createMode === 'manual' && !interfaceCreate.domainAliasDNS" class="mb-4">
                  <label class="block text-sm font-medium dark:text-neutral-300 mb-1">
                    DNS Override
                    <span class="text-gray-400 font-normal">(optional)</span>
                  </label>
                  <input v-model="interfaceCreate.dns" type="text"
                    placeholder="e.g. 1.1.1.1, 8.8.8.8"
                    class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
                  <p class="text-xs text-gray-400 dark:text-neutral-500 mt-1">
                    DNS servers listed after the tunnel address in client configs.
                    Leave empty to use the global setting
                    <span v-if="globalSettings.dns"> (currently: <code>{{ globalSettings.dns }}</code>)</span>.
                  </p>
                </div>

				<div v-if="interfaceCreate.protocol === 'amneziawg-3.1' && !globalSettings.awg3Supported" class="mb-4 p-3 rounded text-sm text-red-700 bg-red-50 dark:bg-red-900/20 dark:text-red-300">
				  {{ globalSettings.awg3SupportError || 'This runtime does not support AWG 3.1.' }}
				</div>

                <div class="mb-4">
                  <label class="block text-sm font-medium dark:text-neutral-300 mb-1">MTU (0 = auto)</label>
                  <input v-model.number="interfaceCreate.mtu" type="number" min="0" max="9000"
                    class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
                </div>

				<!-- Versioned AmneziaWG settings -->
				<div v-if="interfaceCreate.protocol.startsWith('amneziawg-')" class="awg-settings-panel mb-4 p-4 rounded">
                  <button type="button" class="amnezia-parameters-toggle" @click="showCreateAmneziaParams = !showCreateAmneziaParams" :aria-expanded="String(showCreateAmneziaParams)" aria-controls="interfaceCreate-amnezia-parameters">
                    {{ showCreateAmneziaParams ? 'Hide' : 'Show' }} Amnezia {{ interfaceCreate.protocol === 'amneziawg-3.1' ? '3.1' : '2.0' }} Parameters
                  </button>
                  <div v-show="showCreateAmneziaParams" id="interfaceCreate-amnezia-parameters" class="amnezia-parameters-body">
                  <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:12px;">
					<h3 class="font-medium dark:text-neutral-200">AmneziaWG {{ interfaceCreate.protocol === 'amneziawg-3.1' ? '3.1' : '2.0' }} Parameters</h3>
                    <button @click="generateAndFillInterfaceParams()"
                      class="text-sm font-medium text-purple-600 dark:text-purple-400 rounded"
                      style="padding:3px 10px; border:1px solid #9333ea;"
					  title="Generate version-compatible AmneziaWG parameters">
                      Generate ⚡
                    </button>
                  </div>

                  <!-- Profile selector -->
                  <div class="mb-3">
                    <label class="block text-xs font-medium dark:text-neutral-300 mb-1">Obfuscation Profile</label>
                    <select v-content-select v-model="interfaceCreate.selectedTemplateId"
                      @change="onInterfaceTemplateSelect(interfaceCreate.selectedTemplateId)"
                      class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
                      <option value="">— Manual entry —</option>
					  <option v-for="t in templates.filter(x => (x.protocolVersion || '2.0') === (interfaceCreate.protocol === 'amneziawg-3.1' ? '3.1' : '2.0'))" :key="t.id" :value="t.id">{{ t.name }}</option>
                    </select>
                    <p class="text-xs text-gray-400 dark:text-neutral-500 mt-1">
                      Select a saved profile to fill parameters automatically, or enter manually below.
                    </p>
                  </div>

                  <div class="grid grid-cols-3 gap-3 mb-3">
                    <div>
                      <label class="block text-xs font-medium dark:text-neutral-300 mb-1">Jc</label>
                      <input v-model.number="interfaceCreate.settings.jc" type="number"
                        class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
                    </div>
                    <div>
                      <label class="block text-xs font-medium dark:text-neutral-300 mb-1">Jmin</label>
                      <input v-model.number="interfaceCreate.settings.jmin" type="number"
                        class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
                    </div>
                    <div>
                      <label class="block text-xs font-medium dark:text-neutral-300 mb-1">Jmax</label>
                      <input v-model.number="interfaceCreate.settings.jmax" type="number"
                        class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
                    </div>
                  </div>

                  <div class="grid grid-cols-4 gap-3 mb-3">
                    <div>
                      <label class="block text-xs font-medium dark:text-neutral-300 mb-1">S1</label>
                      <input v-model.number="interfaceCreate.settings.s1" type="number"
                        class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
                    </div>
                    <div>
                      <label class="block text-xs font-medium dark:text-neutral-300 mb-1">S2</label>
                      <input v-model.number="interfaceCreate.settings.s2" type="number"
                        class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
                    </div>
                    <div>
                      <label class="block text-xs font-medium dark:text-neutral-300 mb-1">S3</label>
                      <input v-model.number="interfaceCreate.settings.s3" type="number"
                        class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
                    </div>
                    <div>
                      <label class="block text-xs font-medium dark:text-neutral-300 mb-1">S4</label>
                      <input v-model.number="interfaceCreate.settings.s4" type="number"
                        class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
                    </div>
                  </div>

                  <div class="grid grid-cols-2 gap-3 mb-3">
                    <div>
                      <label class="block text-xs font-medium dark:text-neutral-300 mb-1">H1</label>
                      <input v-model="interfaceCreate.settings.h1" type="text"
                        class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 font-mono">
                    </div>
                    <div>
                      <label class="block text-xs font-medium dark:text-neutral-300 mb-1">H2</label>
                      <input v-model="interfaceCreate.settings.h2" type="text"
                        class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 font-mono">
                    </div>
                    <div>
                      <label class="block text-xs font-medium dark:text-neutral-300 mb-1">H3</label>
                      <input v-model="interfaceCreate.settings.h3" type="text"
                        class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 font-mono">
                    </div>
                    <div>
                      <label class="block text-xs font-medium dark:text-neutral-300 mb-1">H4</label>
                      <input v-model="interfaceCreate.settings.h4" type="text"
                        class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 font-mono">
                    </div>
                  </div>

                  <!-- I1-I5: protocol imitation (optional) -->
                  <div class="mt-3 pt-3">
                    <p class="text-xs text-purple-600 dark:text-purple-400 mb-2 font-medium">
                      I1–I5 — Protocol Imitation <span class="font-normal opacity-75">(optional, leave empty to disable)</span>
                    </p>
                    <div class="grid grid-cols-5 gap-2">
                      <div>
                        <label class="block text-xs font-medium dark:text-neutral-300 mb-1">I1</label>
                        <input v-model="interfaceCreate.settings.i1" type="text" placeholder="e.g. 1-100"
                          class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 font-mono">
                      </div>
                      <div>
                        <label class="block text-xs font-medium dark:text-neutral-300 mb-1">I2</label>
                        <input v-model="interfaceCreate.settings.i2" type="text" placeholder="e.g. 1-100"
                          class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 font-mono">
                      </div>
                      <div>
                        <label class="block text-xs font-medium dark:text-neutral-300 mb-1">I3</label>
                        <input v-model="interfaceCreate.settings.i3" type="text" placeholder="e.g. 1-100"
                          class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 font-mono">
                      </div>
                      <div>
                        <label class="block text-xs font-medium dark:text-neutral-300 mb-1">I4</label>
                        <input v-model="interfaceCreate.settings.i4" type="text" placeholder="e.g. 1-100"
                          class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 font-mono">
                      </div>
                      <div>
                        <label class="block text-xs font-medium dark:text-neutral-300 mb-1">I5</label>
                        <input v-model="interfaceCreate.settings.i5" type="text" placeholder="e.g. 1-100"
                          class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 font-mono">
                      </div>
                    </div>
                  </div>

				  <div v-if="interfaceCreate.protocol === 'amneziawg-3.1'" class="mt-3 pt-3">
					<p class="text-xs font-medium text-purple-600 dark:text-purple-400 mb-2">AWG 3.1 transport protection</p>
					<label class="block text-xs font-medium dark:text-neutral-300 mb-1">HeaderProtectionKey (32-byte Base64)</label>
					<input v-model="interfaceCreate.settings.headerProtectionKey" class="w-full px-2 py-1 text-xs border rounded font-mono dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
					<div class="grid grid-cols-2 gap-2 mt-2">
					  <label v-for="field in [{k:'contentPaddingAddition',l:'Content padding'},{k:'rekeyAfterTime',l:'Rekey after'},{k:'rekeyTimeout',l:'Rekey timeout'},{k:'rejectAfterTime',l:'Reject after'},{k:'keepaliveTimeout',l:'Keepalive timeout'},{k:'maxHandshakeAttempts',l:'Handshake attempts'}]" :key="field.k" class="text-xs dark:text-neutral-300">
						{{ field.l }} <input v-model="interfaceCreate.settings[field.k]" placeholder="min-max" class="w-full px-2 py-1 mt-1 border rounded font-mono dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
					  </label>
					</div>
					<div class="flex gap-4 mt-2 text-xs dark:text-neutral-300">
					  <label><input type="checkbox" v-model="interfaceCreate.settings.randomTrailers"> Random trailers</label>
					  <label><input type="checkbox" v-model="interfaceCreate.settings.disableCookies"> Disable cookies</label>
					</div>
					<p class="text-xs text-gray-400 mt-2">S1–S4 must be at least 12 when header protection is enabled. Optional fields may be empty; values may be single numbers or min-max ranges.</p>
				  </div>

                  </div>
                </div>
</div><!-- end manual form -->

            </div>

            <div class="modal-section dark:border-neutral-600">
              <div class="flex gap-3 justify-end">
                <button @click="showInterfaceCreate = false"
                  class="px-4 py-2 border border-gray-300 dark:border-neutral-500 rounded hover:bg-gray-50 dark:hover:bg-neutral-600 dark:text-neutral-200 transition modal-action modal-action-cancel">
                  Cancel
                </button>
                <!-- Create button calls the appropriate method based on createMode -->
                <button @click="createMode==='quick' ? quickCreateTunnelInterface() : createTunnelInterface()"
                  :disabled="interfaceMutationInFlight || (createMode === 'manual' && interfaceDefaultsLoading)"
                  :class="createMode==='quick'
                    ? 'px-4 py-2 bg-purple-600 text-white rounded transition'
                    : 'px-4 py-2 bg-green-600 text-white rounded transition'">
                  {{ createMode === 'quick' ? 'Create &amp; Start' : 'Create' }}
                </button>
              </div>
            </div>
          </div>
        </div>
</template>
