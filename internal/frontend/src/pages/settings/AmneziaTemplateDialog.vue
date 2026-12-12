<script setup>
defineOptions({ compatConfig: { MODE: 3 } });
defineProps([
  'randomiseTemplateH', 'saveTemplate', 'templateEditTarget', 'templateForm',
]);
const showTemplateModal = defineModel('showTemplateModal');
</script>

<template>
        <div v-if="showTemplateModal"
          class="modal-overlay"
         >

          <div class="bg-white dark:bg-neutral-700 modal-panel modal-panel-md">
            <div class="modal-header dark:border-neutral-600">
              <h2 class="text-xl font-medium dark:text-neutral-200">
				{{ templateEditTarget ? 'Edit Template' : 'New template' }}
              </h2>
            </div>

            <div class="modal-body">

              <!-- Name + Default -->
              <div class="flex gap-3 items-end">
                <div class="flex-grow">
                  <label class="block text-sm font-medium dark:text-neutral-300 mb-1">Name <span class="text-red-500">*</span></label>
                  <input v-model="templateForm.name" type="text" placeholder="e.g. My Obfuscation Profile"
                    class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 text-sm">
                </div>
                <label class="flex items-center gap-2 mb-2 cursor-pointer whitespace-nowrap">
                  <input type="checkbox" v-model="templateForm.isDefault" class="w-4 h-4">
                  <span class="text-sm dark:text-neutral-300">Default</span>
                </label>
              </div>

			  <div>
				<label class="block text-sm font-medium dark:text-neutral-300 mb-1">Protocol version</label>
				<select v-content-select v-model="templateForm.protocolVersion" :disabled="!!templateEditTarget" class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 text-sm">
				  <option value="3.1">AWG 3.1</option>
				  <option value="2.0">AWG 2.0</option>
				  <option value="1.0">AWG 1.0</option>
				</select>
			  </div>

              <!-- Host (SNI) -->
              <div>
                <label class="block text-sm font-medium dark:text-neutral-300 mb-1">
                  Custom Host <span class="text-gray-400 dark:text-neutral-500 font-normal">(SNI, optional)</span>
                </label>
                <input v-model="templateForm.host" type="text" placeholder="e.g. example.com"
                  class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 text-sm">
                <p class="text-xs text-gray-400 dark:text-neutral-500 mt-1">
                  Hostname embedded in generated mimicry packets. This does not change the tunnel endpoint.
                </p>
              </div>

              <div>
                <label class="block text-sm font-medium dark:text-neutral-300 mb-1">CPS packet size budget (bytes, 0 = unspecified)</label>
                <input v-model.number="templateForm.mtu" type="number" min="0" max="9000" class="awg-generator-control border border-gray-300 dark:border-neutral-500 dark:bg-neutral-600 dark:text-neutral-100 rounded px-3 py-2 text-sm">
                <p class="text-xs text-gray-400 dark:text-neutral-500 mt-1">Generation metadata only. Editing it does not resize existing packets or change the interface MTU.</p>
              </div>
              <!-- Jc / Jmin / Jmax -->
              <div>
                <p class="text-xs font-semibold uppercase text-gray-400 dark:text-neutral-500 mb-2 tracking-wide">Junk Parameters</p>
                <div class="grid grid-cols-3 gap-3">
                  <div>
                    <label class="block text-xs font-medium dark:text-neutral-300 mb-1">Jc</label>
                    <input v-model.number="templateForm.jc" type="number"
                      class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
                  </div>
                  <div>
                    <label class="block text-xs font-medium dark:text-neutral-300 mb-1">Jmin</label>
                    <input v-model.number="templateForm.jmin" type="number"
                      class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
                  </div>
                  <div>
                    <label class="block text-xs font-medium dark:text-neutral-300 mb-1">Jmax</label>
                    <input v-model.number="templateForm.jmax" type="number"
                      class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
                  </div>
                </div>
              </div>

              <!-- S1-S4 -->
              <div>
                <p class="text-xs font-semibold uppercase text-gray-400 dark:text-neutral-500 mb-2 tracking-wide">Size Parameters</p>
                <div class="grid grid-cols-4 gap-3">
                  <div v-for="k in ['s1','s2','s3','s4']" :key="k">
                    <label class="block text-xs font-medium dark:text-neutral-300 mb-1">{{ k.toUpperCase() }}</label>
                    <input v-model.number="templateForm[k]" type="number"
                      class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
                  </div>
                </div>
              </div>

              <!-- H1-H4 -->
              <div>
                <div class="flex items-center mb-2">
                  <p class="text-xs font-semibold uppercase text-gray-400 dark:text-neutral-500 tracking-wide flex-grow">
                    Hash Ranges (H1–H4)
                  </p>
                  <button @click="randomiseTemplateH()"
                    class="text-xs text-purple-600 dark:text-purple-400 hover:underline">
                    Randomise
                  </button>
                </div>
                <p class="text-xs text-gray-400 dark:text-neutral-500 mb-2">
                  Format: <code class="font-mono">start-end</code> (e.g. <code class="font-mono">5000000-55000000</code>).
                  Copied unchanged when applied; both tunnel sides must use identical values.
                </p>
                <div class="grid grid-cols-2 gap-3">
                  <div v-for="k in ['h1','h2','h3','h4']" :key="k">
                    <label class="block text-xs font-medium dark:text-neutral-300 mb-1">{{ k.toUpperCase() }}</label>
                    <input v-model="templateForm[k]" type="text" placeholder="start-end"
                      class="w-full px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 font-mono">
                  </div>
                </div>
              </div>

              <!-- I1-I5 -->
              <div>
                <p class="text-xs font-semibold uppercase text-gray-400 dark:text-neutral-500 mb-2 tracking-wide">
                  Imitation Parameters (I1–I5)
                </p>
                <p class="text-xs text-gray-400 dark:text-neutral-500 mb-2">
                  Optional. Full obfuscation: I1 starts with <code class="font-mono">&lt;r 2&gt; &lt;b 0x...&gt;</code>.
                </p>
                <div style="display:flex; flex-direction:column; gap:8px;">
                  <div v-for="k in ['i1','i2','i3','i4','i5']" :key="k" class="flex items-center gap-2">
                    <label class="text-xs font-medium dark:text-neutral-300 w-6 flex-shrink-0">{{ k.toUpperCase() }}</label>
                    <input v-model="templateForm[k]" type="text" :placeholder="k === 'i1' ? '<r 2> <b 0x...>' : 'optional'"
                      class="flex-1 px-2 py-1 text-sm border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 font-mono">
                  </div>
                </div>
              </div>

			  <div v-if="templateForm.protocolVersion === '3.1'">
				<p class="text-xs font-semibold uppercase text-gray-400 dark:text-neutral-500 mb-2 tracking-wide">AWG 3.1 transport protection</p>
				<label class="block text-xs font-medium dark:text-neutral-300 mb-1">HeaderProtectionKey</label>
				<input v-model="templateForm.headerProtectionKey" class="w-full px-2 py-1 text-xs border rounded font-mono dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
				<div class="grid grid-cols-2 gap-2 mt-2">
				  <label v-for="field in [{k:'contentPaddingAddition',l:'Content padding'},{k:'rekeyAfterTime',l:'Rekey after'},{k:'rekeyTimeout',l:'Rekey timeout'},{k:'rejectAfterTime',l:'Reject after'},{k:'keepaliveTimeout',l:'Keepalive timeout'},{k:'maxHandshakeAttempts',l:'Handshake attempts'}]" :key="field.k" class="text-xs dark:text-neutral-300">
					{{ field.l }} <input v-model="templateForm[field.k]" placeholder="min-max" class="w-full px-2 py-1 mt-1 border rounded font-mono dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
				  </label>
				</div>
				<div class="flex gap-4 mt-2 text-xs dark:text-neutral-300">
				  <label><input type="checkbox" v-model="templateForm.randomTrailers"> Random trailers</label>
				  <label><input type="checkbox" v-model="templateForm.disableCookies"> Disable cookies</label>
				</div>
				<p class="text-xs text-gray-400 mt-2">S1–S4 must be at least 12 when header protection is enabled. Leave optional fields empty to use protocol defaults; values may be single numbers or min-max ranges.</p>
			  </div>

            </div><!-- /content area -->

            <div class="modal-section dark:border-neutral-600">
              <div class="flex gap-3 justify-end">
                <button @click="showTemplateModal = false"
                  class="px-4 py-2 border border-gray-300 dark:border-neutral-500 rounded hover:bg-gray-50 dark:hover:bg-neutral-600 dark:text-neutral-200 transition text-sm modal-action modal-action-cancel">
                  Cancel
                </button>
                <button @click="saveTemplate()" :class="{ 'modal-action': !!templateEditTarget, 'modal-action-save': !!templateEditTarget }"
                  :disabled="!templateForm.name"
                  class="px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white rounded transition text-sm font-medium">
                  {{ templateEditTarget ? 'Save Changes' : 'Create Template' }}
                </button>
              </div>
            </div>
          </div>
        </div>
</template>
