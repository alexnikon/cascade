<script setup>
defineOptions({ compatConfig: { MODE: 3 } });
defineProps([
  'globalSettings', 'interfaceEdit', 'interfaceMutationInFlight', 'mssMode',
  'onEditInterfaceTemplateSelect', 'onMssSelectChange', 'saveInterfaceEdit', 'templates',
]);
const showEditAmneziaParams = defineModel('showEditAmneziaParams');
const showInterfaceEdit = defineModel('showInterfaceEdit');
</script>

<template>
        <div v-if="showInterfaceEdit"
          class="modal-overlay"
         >

          <div class="bg-white dark:bg-neutral-700 flex flex-col modal-panel modal-panel-md">

            <!-- Header -->
            <div class="modal-header dark:border-neutral-600">
              <h2 class="text-2xl font-medium dark:text-neutral-200">Edit Interface</h2>
              <p class="text-sm text-gray-500 dark:text-neutral-400 mt-1">
                {{ interfaceEdit.id }}
                <span class="ui-badge ml-2 px-2 py-0.5 text-xs rounded"
				  :class="interfaceEdit.protocol.startsWith('amneziawg-')
                    ? 'bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300'
                    : 'bg-gray-100 text-gray-600 dark:bg-neutral-600 dark:text-neutral-300'">
				  {{ interfaceEdit.protocol === 'amneziawg-3.1' ? 'AWG 3.1' : (interfaceEdit.protocol === 'amneziawg-2.0' ? 'AWG 2.0' : 'WireGuard') }}
                </span>
              </p>
            </div>

            <!-- Body -->
            <div style="padding:16px 24px 24px;">

              <!-- Name -->
              <div class="mb-4">
                <label class="block text-sm font-medium dark:text-neutral-300 mb-1">Name</label>
                <input v-model="interfaceEdit.name" type="text" placeholder="e.g., Main VPN Hub"
                  class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
              </div>

              <!-- Tunnel Address -->
              <div class="mb-4">
                <label class="block text-sm font-medium dark:text-neutral-300 mb-1">
                  Tunnel Address <span class="text-red-500">*</span>
                </label>
                <input v-model="interfaceEdit.address" type="text" placeholder="e.g., 10.100.0.1/24"
                  class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
                <p class="text-xs text-gray-400 dark:text-neutral-500 mt-1">
                  CIDR format. Changing this will regenerate peer configs — reconnect clients after saving.
                </p>
              </div>

              <!-- Listen Port -->
              <div class="mb-4">
                <label class="block text-sm font-medium dark:text-neutral-300 mb-1">Listen Port</label>
                <input v-model.number="interfaceEdit.listenPort" type="number" min="1024" max="65535"
                  placeholder="auto"
                  class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
                <p class="text-xs text-gray-400 dark:text-neutral-500 mt-1">
                  Leave empty to keep current port. Changes take effect after save (hot-reload).
                </p>
              </div>

              <!-- Disable Routes -->
              <div class="mb-4">
                <label class="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" v-model="interfaceEdit.disableRoutes" class="w-4 h-4">
                  <span class="text-sm font-medium dark:text-neutral-300">Disable Routing (Table = off)</span>
                </label>
                <p class="text-xs text-gray-400 dark:text-neutral-500 mt-1">
                  Enable for S2S interconnect interfaces (no NAT, no default route).
                </p>
              </div>

              <!-- Disable auto NAT (MASQUERADE) -->
              <div class="mb-4">
                <label class="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" v-model="interfaceEdit.natDisabled" class="w-4 h-4"
                    :disabled="interfaceEdit.disableRoutes">
                  <span class="text-sm font-medium dark:text-neutral-300"
                    :style="interfaceEdit.disableRoutes ? 'opacity:0.5' : ''">
                    Disable auto NAT (MASQUERADE)
                  </span>
                </label>
                <p class="text-xs text-gray-400 dark:text-neutral-500" style="margin-top:4px">
                  When enabled, the automatic MASQUERADE rule is removed from PostUp.
                  Use this when you manage NAT manually or via an explicit NAT rule.
                  Requires interface restart to take effect.
                </p>
              </div>

              <div v-if="!interfaceEdit.disableRoutes" class="mb-4">
                <label for="direct-egress-ipv4" class="block text-sm font-medium dark:text-neutral-300 mb-1">Direct Egress IPv4</label>
                <input id="direct-egress-ipv4" v-model.trim="interfaceEdit.directEgressIPv4" type="text"
                  placeholder="Use existing NAT"
                  class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
                <p class="text-xs text-gray-500 dark:text-neutral-400 mt-1">
                  Use a secondary WAN address for direct traffic matching ru_ips. VPN endpoints and gateway routes stay independent.
                </p>
                <label class="flex items-center gap-2 mt-2">
                  <input type="checkbox" v-model="interfaceEdit.strictEgress" class="w-4 h-4">
                  <span class="text-sm font-medium dark:text-neutral-300">Strict Egress</span>
                </label>
                <p class="text-xs text-gray-500 dark:text-neutral-400 mt-1">
                  Block direct WAN traffic using another source address, including direct IPv6.
                </p>
                <p v-if="interfaceEdit.directEgressStatus && (interfaceEdit.directEgressIPv4 || interfaceEdit.directEgressStatus.error)"
                  class="text-xs mt-1" :class="interfaceEdit.directEgressStatus.error ? 'text-red-600 dark:text-red-400' : 'text-gray-500 dark:text-neutral-400'">
                  {{ interfaceEdit.directEgressStatus.error || (interfaceEdit.directEgressStatus.state === 'applied' ? 'Applied on ' + interfaceEdit.directEgressStatus.wan : 'Inactive') }}
                </p>
              </div>

              <!-- Public Host Override -->
              <div class="mb-4">
                <label class="block text-sm font-medium dark:text-neutral-300 mb-1">
                  Public Host Override
                  <span class="text-gray-400 font-normal">(optional)</span>
                </label>
                <input v-model="interfaceEdit.publicHost" type="text"
                  placeholder="e.g. 1.2.3.4 or vpn-relay.example.com"
                  class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
                <p class="text-xs text-gray-400 dark:text-neutral-500 mt-1">
                  When set, this IP/hostname is used as the <code>Endpoint</code> in client peer configs
                  instead of the global Public IP. Use for transit (relay) setups where clients connect
                  to a different server. Leave empty to use the global setting.
                </p>
              </div>

              <div class="mb-4">
 <label class="flex items-center gap-2 text-sm dark:text-neutral-300">
 <input type="checkbox" v-model="interfaceEdit.domainAliasDNS"> Use Cascade DNS
 </label>
 <p v-if="interfaceEdit.domainAliasDNSStatus.error" class="text-xs text-red-500 mt-1">{{ interfaceEdit.domainAliasDNSStatus.error }}</p>
 <p v-if="interfaceEdit.domainAliasDNSStatus.ready" class="text-xs text-green-600 mt-1">DNS ready at {{ interfaceEdit.domainAliasDNSStatus.address }}</p>
 <p class="text-xs text-gray-400 mt-1">Learn Domain Alias suffixes from DNS queries sent to the tunnel address. Secure DNS (DoH/DoT) bypasses this feature.</p>
 </div>
 <!-- DNS Override -->
              <div v-if="!interfaceEdit.domainAliasDNS" class="mb-4">
                <label class="block text-sm font-medium dark:text-neutral-300 mb-1">
                  DNS Override
                  <span class="text-gray-400 font-normal">(optional)</span>
                </label>
                <input v-model="interfaceEdit.dns" type="text"
                  placeholder="e.g. 1.1.1.1, 8.8.8.8"
                  class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
                <p class="text-xs text-gray-400 dark:text-neutral-500 mt-1">
                  DNS servers listed after the tunnel address in client configs.
                  Leave empty to use the global setting
                  <span v-if="globalSettings.dns"> (currently: <code>{{ globalSettings.dns }}</code>)</span>.
                </p>
              </div>

              <!-- MTU Override -->
              <div class="mb-4">
                <label class="block text-sm font-medium dark:text-neutral-300 mb-1">
                  MTU Override
                  <span class="text-gray-400 font-normal">(optional)</span>
                </label>
                <div style="display:flex; align-items:center; gap:8px;">
                  <input v-model.number="interfaceEdit.mtu" type="number" min="0" max="9000"
                    placeholder="0 = use global"
                    class="w-32 px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 text-sm">
                  <span v-if="interfaceEdit.mtu === 0 && interfaceEdit.kernelMtu > 0"
                    class="text-sm text-gray-400 dark:text-neutral-500">
                    auto · <strong class="dark:text-neutral-300">{{ interfaceEdit.kernelMtu }}</strong>
                  </span>
                </div>
                <p class="text-xs text-gray-400 dark:text-neutral-500 mt-1">
                  Overrides the global MTU for this interface only. 0 = use global setting.
                </p>
              </div>

              <!-- MSS Clamping (client interfaces only) -->
              <div v-if="!interfaceEdit.disableRoutes" class="mb-4">
                <label class="block text-sm font-medium dark:text-neutral-300 mb-1">
                  MSS Clamping
                  <span class="text-gray-400 font-normal">(optional)</span>
                </label>
                <div style="display:flex; align-items:center; gap:8px;">
                  <select v-content-select :value="mssMode" @change="onMssSelectChange"
                    class="px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 text-sm">
                    <option value="disabled">Disabled</option>
                    <option value="auto">Auto (PMTU)</option>
                    <option value="manual">Manual</option>
                  </select>
                  <input v-if="mssMode === 'manual'" v-model.number="interfaceEdit.mss"
                    type="number" min="500" max="9000" placeholder="1380"
                    class="w-24 px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 text-sm">
                </div>
                <p class="text-xs text-gray-400 dark:text-neutral-500 mt-1">
                  Clamps TCP MSS in SYN packets (both directions) to prevent fragmentation through the tunnel.
                  Auto uses <code class="font-mono">--clamp-mss-to-pmtu</code>; Manual sets a fixed value (e.g. 1380 for MTU 1420).
                </p>
              </div>

			  <!-- Versioned AmneziaWG settings -->
			  <div v-if="interfaceEdit.protocol.startsWith('amneziawg-')" class="awg-settings-panel mb-4 p-4 rounded">
                  <button type="button" class="amnezia-parameters-toggle" @click="showEditAmneziaParams = !showEditAmneziaParams" :aria-expanded="String(showEditAmneziaParams)" aria-controls="interfaceEdit-amnezia-parameters">
                    {{ showEditAmneziaParams ? 'Hide' : 'Show' }} Amnezia {{ interfaceEdit.protocol === 'amneziawg-3.1' ? '3.1' : '2.0' }} Parameters
                  </button>
                  <div v-show="showEditAmneziaParams" id="interfaceEdit-amnezia-parameters" class="amnezia-parameters-body">
				<p class="font-medium dark:text-neutral-200 mb-3">AmneziaWG {{ interfaceEdit.protocol === 'amneziawg-3.1' ? '3.1' : '2.0' }} Settings</p>

                <!-- Template dropdown -->
                <div class="mb-3">
                  <label class="block text-xs font-medium dark:text-neutral-300 mb-1">Apply Profile</label>
                  <select v-content-select v-model="interfaceEdit.selectedTemplateId"
                    @change="onEditInterfaceTemplateSelect(interfaceEdit.selectedTemplateId)"
                    class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
                    <option value="">— Keep current / manual entry —</option>
					<option v-for="t in templates.filter(x => (x.protocolVersion || '2.0') === (interfaceEdit.protocol === 'amneziawg-3.1' ? '3.1' : '2.0'))" :key="t.id" :value="t.id">{{ t.name }}</option>
                  </select>
                  <p class="text-xs text-gray-400 dark:text-neutral-500 mt-1">
                    Select a saved profile to overwrite parameters below, or edit manually.
                  </p>
                </div>

                <!-- Jc / Jmin / Jmax -->
                <div class="grid grid-cols-3 gap-3 mb-3">
                  <div>
                    <label class="block text-xs font-medium dark:text-neutral-300 mb-1">Jc</label>
                    <input v-model.number="interfaceEdit.settings.jc" type="number"
                      class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 font-mono">
                  </div>
                  <div>
                    <label class="block text-xs font-medium dark:text-neutral-300 mb-1">Jmin</label>
                    <input v-model.number="interfaceEdit.settings.jmin" type="number"
                      class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 font-mono">
                  </div>
                  <div>
                    <label class="block text-xs font-medium dark:text-neutral-300 mb-1">Jmax</label>
                    <input v-model.number="interfaceEdit.settings.jmax" type="number"
                      class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 font-mono">
                  </div>
                </div>

                <!-- S1 / S2 / S3 / S4 -->
                <div class="grid grid-cols-4 gap-3 mb-3">
                  <div>
                    <label class="block text-xs font-medium dark:text-neutral-300 mb-1">S1</label>
                    <input v-model.number="interfaceEdit.settings.s1" type="number"
                      class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 font-mono">
                  </div>
                  <div>
                    <label class="block text-xs font-medium dark:text-neutral-300 mb-1">S2</label>
                    <input v-model.number="interfaceEdit.settings.s2" type="number"
                      class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 font-mono">
                  </div>
                  <div>
                    <label class="block text-xs font-medium dark:text-neutral-300 mb-1">S3</label>
                    <input v-model.number="interfaceEdit.settings.s3" type="number"
                      class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 font-mono">
                  </div>
                  <div>
                    <label class="block text-xs font-medium dark:text-neutral-300 mb-1">S4</label>
                    <input v-model.number="interfaceEdit.settings.s4" type="number"
                      class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 font-mono">
                  </div>
                </div>

                <!-- H1 / H2 / H3 / H4 -->
                <div class="grid grid-cols-2 gap-3 mb-3">
                  <div>
                    <label class="block text-xs font-medium dark:text-neutral-300 mb-1">H1 <span class="text-red-500">*</span></label>
                    <input v-model="interfaceEdit.settings.h1" type="text" placeholder="e.g. 5-50000000"
                      class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 font-mono">
                  </div>
                  <div>
                    <label class="block text-xs font-medium dark:text-neutral-300 mb-1">H2 <span class="text-red-500">*</span></label>
                    <input v-model="interfaceEdit.settings.h2" type="text" placeholder="e.g. 1073741828-1123741828"
                      class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 font-mono">
                  </div>
                  <div>
                    <label class="block text-xs font-medium dark:text-neutral-300 mb-1">H3 <span class="text-red-500">*</span></label>
                    <input v-model="interfaceEdit.settings.h3" type="text" placeholder="e.g. 2147483651-2197483651"
                      class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 font-mono">
                  </div>
                  <div>
                    <label class="block text-xs font-medium dark:text-neutral-300 mb-1">H4 <span class="text-red-500">*</span></label>
                    <input v-model="interfaceEdit.settings.h4" type="text" placeholder="e.g. 3221225479-3271225479"
                      class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 font-mono">
                  </div>
                </div>
                <p class="text-xs text-gray-400 dark:text-neutral-500 mb-3">
                  H1-H4 must match on both sides of the tunnel. Both sides must use the same ranges.
                </p>

                <!-- I1-I5 (optional) -->
                <div class="dark:border-purple-700" style="margin-top:12px; padding-top:12px; border-top:1px solid #e9d5ff;">
                  <p class="text-xs font-medium dark:text-neutral-300 mb-2">I1-I5 (optional, advanced)</p>
                  <div class="grid grid-cols-5 gap-2">
                    <div>
                      <label class="block text-xs font-medium dark:text-neutral-300 mb-1">I1</label>
                      <input v-model="interfaceEdit.settings.i1" type="text" placeholder="1-100"
                        class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 font-mono">
                    </div>
                    <div>
                      <label class="block text-xs font-medium dark:text-neutral-300 mb-1">I2</label>
                      <input v-model="interfaceEdit.settings.i2" type="text" placeholder="1-100"
                        class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 font-mono">
                    </div>
                    <div>
                      <label class="block text-xs font-medium dark:text-neutral-300 mb-1">I3</label>
                      <input v-model="interfaceEdit.settings.i3" type="text" placeholder="1-100"
                        class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 font-mono">
                    </div>
                    <div>
                      <label class="block text-xs font-medium dark:text-neutral-300 mb-1">I4</label>
                      <input v-model="interfaceEdit.settings.i4" type="text" placeholder="1-100"
                        class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 font-mono">
                    </div>
                    <div>
                      <label class="block text-xs font-medium dark:text-neutral-300 mb-1">I5</label>
                      <input v-model="interfaceEdit.settings.i5" type="text" placeholder="1-100"
                        class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 font-mono">
                    </div>
                  </div>
                </div>
				<div v-if="interfaceEdit.protocol === 'amneziawg-3.1'" class="dark:border-purple-700" style="margin-top:12px; padding-top:12px; border-top:1px solid #e9d5ff;">
				  <label class="block text-xs font-medium dark:text-neutral-300 mb-1">HeaderProtectionKey</label>
				  <input v-model="interfaceEdit.settings.headerProtectionKey" class="w-full px-2 py-1 text-xs border rounded font-mono dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
				  <div class="grid grid-cols-2 gap-2 mt-2">
					<label v-for="field in [{k:'contentPaddingAddition',l:'Content padding'},{k:'rekeyAfterTime',l:'Rekey after'},{k:'rekeyTimeout',l:'Rekey timeout'},{k:'rejectAfterTime',l:'Reject after'},{k:'keepaliveTimeout',l:'Keepalive timeout'},{k:'maxHandshakeAttempts',l:'Handshake attempts'}]" :key="field.k" class="text-xs dark:text-neutral-300">
					  {{ field.l }} <input v-model="interfaceEdit.settings[field.k]" class="w-full px-2 py-1 mt-1 border rounded font-mono dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
					</label>
				  </div>
				  <div class="flex gap-4 mt-2 text-xs dark:text-neutral-300">
					<label><input type="checkbox" v-model="interfaceEdit.settings.randomTrailers"> Random trailers</label>
					<label><input type="checkbox" v-model="interfaceEdit.settings.disableCookies"> Disable cookies</label>
				  </div>
				</div>

                  </div>
                </div>

            </div><!-- /Body -->

            <!-- Footer -->
            <div class="modal-section dark:border-neutral-600">
              <div class="flex gap-3 justify-end">
                <button @click="showInterfaceEdit = false"
                  class="px-4 py-2 border border-gray-300 dark:border-neutral-500 rounded hover:bg-gray-50 dark:hover:bg-neutral-600 dark:text-neutral-200 transition modal-action modal-action-cancel">
                  Cancel
                </button>
                <button @click="saveInterfaceEdit" :disabled="interfaceMutationInFlight"
                  class="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded transition modal-action modal-action-save">
                  Save
                </button>
              </div>
            </div>

          </div>
        </div>
</template>
