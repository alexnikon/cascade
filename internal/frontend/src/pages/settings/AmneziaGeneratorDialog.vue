<script setup>
defineOptions({ compatConfig: { MODE: 3 } });
defineProps([
  'applyGeneratorRecommendations', 'generateForm', 'generateParams', 'generatedParams', 'generatedResult',
  'generatingParams', 'generatorCatalog', 'generatorClient', 'saveGeneratedTemplate',
  'savingGeneratedTemplate', 'useGeneratedInForm',
]);
const generatorUseRecommended = defineModel('generatorUseRecommended');
const showGenerateModal = defineModel('showGenerateModal');
</script>

<template>
        <div v-if="showGenerateModal"
          class="modal-overlay awg-generator-overlay"
         >
          <div class="bg-white dark:bg-neutral-700 modal-panel awg-generator-panel">
            <div class="awg-generator-header dark:border-neutral-600">
              <div class="flex items-start justify-between" style="gap:16px;">
				<div>
				  <div class="flex items-center" style="gap:9px;">
				    <span aria-hidden="true" style="font-size:1.2rem; line-height:1;">⚡</span>
				    <h2 class="text-lg font-semibold dark:text-neutral-100">Generate AmneziaWG Profile</h2>
				  </div>
				  <p class="text-sm text-gray-500 dark:text-neutral-400" style="margin-top:5px; line-height:1.45;">
				    Generate obfuscation parameters with Architect 4.5.2 profiles and client limits.
				  </p>
                  <a href="https://architect.vai-rice.space/amneziawg" target="_blank" rel="noopener noreferrer"
                    class="inline-flex items-center border border-gray-300 dark:border-neutral-500 rounded px-3 py-2 text-sm text-gray-700 dark:text-neutral-100 hover:bg-gray-100 dark:hover:bg-neutral-600"
                    style="margin-top:10px; gap:6px;">
                    Open Architect <span aria-hidden="true">↗</span>
                  </a>
				</div>
                <button type="button" @click="showGenerateModal = false" :disabled="generatingParams || savingGeneratedTemplate" aria-label="Close profile generator"
                  class="text-gray-400 hover:text-gray-600 dark:hover:text-neutral-200"
                  style="padding:4px; flex-shrink:0;">
                  <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
                  </svg>
                </button>
              </div>
            </div>
            <div class="awg-generator-body dark:text-neutral-200">
              <fieldset class="awg-generator-settings" :disabled="generatingParams || savingGeneratedTemplate">
              <div class="awg-generator-field">
                <label>AWG version</label>
                <div class="awg-generator-segmented">
                <button type="button" @click="generateForm.protocolVersion='3.1'" :class="{ 'is-active': generateForm.protocolVersion === '3.1' }" :aria-pressed="generateForm.protocolVersion === '3.1'">AWG 3.1</button>
                <button type="button" @click="generateForm.protocolVersion='2.0'" :class="{ 'is-active': generateForm.protocolVersion === '2.0' }" :aria-pressed="generateForm.protocolVersion === '2.0'">AWG 2.0</button>
              </div>
                </div>
              <label class="awg-generator-toggle awg-generator-recommended">
                  <input type="checkbox" v-model="generatorUseRecommended" @change="applyGeneratorRecommendations()">
                  <span>Recommended settings for AWG {{ generateForm.protocolVersion }}<small>Restore Architect's recommended generation settings for this version. Keep the selected client, build and template name.</small></span>
                </label>
              <div class="awg-generator-grid">
                <div class="awg-generator-field">
                <label>Protocol profile</label>
                <select v-content-select v-model="generateForm.profile" class="awg-generator-control border border-gray-300 dark:border-neutral-500 dark:bg-neutral-600 dark:text-neutral-100 rounded px-3 py-2 text-sm" >
                <option v-for="profile in generatorCatalog.profiles" :key="profile.id" :value="profile.id">{{ profile.label }}</option>
                </select>
                </div>
                <div class="awg-generator-field">
                <label>Intensity</label>
                <select v-content-select v-model="generateForm.intensity" class="awg-generator-control border border-gray-300 dark:border-neutral-500 dark:bg-neutral-600 dark:text-neutral-100 rounded px-3 py-2 text-sm" >
                <option v-for="level in ['low','medium','high']" :key="level" :value="level">{{ level }}</option>
                </select>
                </div>
                </div>
                <details class="awg-generator-section" open>
                <summary>Compatibility</summary>
                <div class="awg-generator-grid">
                <div class="awg-generator-field">
                <label>Target client</label>
                <select v-content-select v-model="generateForm.clientId" class="awg-generator-control border border-gray-300 dark:border-neutral-500 dark:bg-neutral-600 dark:text-neutral-100 rounded px-3 py-2 text-sm" @change="generateForm.clientRelease = ''">
                <option v-for="client in generatorCatalog.clients" :key="client.id" :value="client.id">{{ client.name }}</option>
                </select>
                </div>
                <div class="awg-generator-field">
                <label>Client build</label>
                <select v-content-select v-model="generateForm.clientRelease" class="awg-generator-control border border-gray-300 dark:border-neutral-500 dark:bg-neutral-600 dark:text-neutral-100 rounded px-3 py-2 text-sm" >
                <option value="">Current build</option>
                <option v-for="release in generatorClient().releases" :key="release.id" :value="release.id">{{ release.label }}</option>
                </select>
                </div>
                </div>
                <p class="awg-generator-hint">Client parser limits are applied automatically. A client selection does not guarantee support for AWG 3.1 in every build.</p>
                <p v-if="generateForm.clientId === 'amneziavpn' &amp;&amp; generateForm.protocolVersion === '3.1' &amp;&amp; generateForm.useHeaderProtection" class="awg-generator-hint">Cascade generates the shared header-protection key. Amnezia VPN must use the same key as the server.</p>
                </details>
                <details class="awg-generator-section">
                <summary>CPS &amp; Mimicry</summary>
                <div class="awg-generator-grid">
                <div class="awg-generator-field">
                <label>Custom host (optional)</label>
                <input v-model.trim="generateForm.host" type="text" placeholder="example.com" autocomplete="off" spellcheck="false" class="awg-generator-control border border-gray-300 dark:border-neutral-500 dark:bg-neutral-600 dark:text-neutral-100 rounded px-3 py-2 text-sm">
                <p class="awg-generator-hint">Hostname embedded by the selected profile; leave empty for the regional pool.</p>
                </div>
                <div class="awg-generator-field">
                <label>Host region</label>
                <select v-content-select v-model="generateForm.hostRegion" class="awg-generator-control border border-gray-300 dark:border-neutral-500 dark:bg-neutral-600 dark:text-neutral-100 rounded px-3 py-2 text-sm" >
                <option v-for="region in generatorCatalog.regions" :key="region" :value="region">{{ region === 'any' ? 'Any region' : region.toUpperCase() }}</option>
                </select>
                </div>
                </div>
                <label class="awg-generator-toggle">
                <input type="checkbox" v-model="generateForm.mimicAll" :disabled="!generatorClient().limits.supportsI1I5">
                <span>Mimic all five packets<small>Use the selected protocol in every CPS slot where supported.</small>
                </span>
                </label>
                <label class="awg-generator-toggle">
                <input type="checkbox" v-model="generateForm.useBrowserFp" :disabled="!generatorClient().limits.supportsI1I5">
                <span>Browser fingerprint<small>Match the packet-size ranges of the selected browser.</small>
                </span>
                </label>
                <div v-if="generateForm.useBrowserFp">
                <div class="awg-generator-field">
                <label>Browser</label>
                <select v-content-select v-model="generateForm.browser" class="awg-generator-control border border-gray-300 dark:border-neutral-500 dark:bg-neutral-600 dark:text-neutral-100 rounded px-3 py-2 text-sm" >
                <option v-for="browser in generatorCatalog.browsers" :key="browser.id" :value="browser.id">{{ browser.label }}</option>
                </select>
                </div>
                </div>
                <div class="awg-generator-grid">
                <label class="awg-generator-toggle">
                <input type="checkbox" v-model="generateForm.useTagC" :disabled="!generatorClient().limits.supportsCpsTagC || !generatorCatalog.serverSupportsTagC || !generatorClient().limits.supportsI1I5">
                <span>Counter &lt;c&gt;<small>Available only when both client and server parsers accept it.</small>
                </span>
                </label>
                <label class="awg-generator-toggle">
                <input type="checkbox" v-model="generateForm.useTagT" :disabled="!generatorClient().limits.supportsI1I5">
                <span>Timestamp &lt;t&gt;<small>Append a four-byte timestamp.</small>
                </span>
                </label>
                <label class="awg-generator-toggle">
                <input type="checkbox" v-model="generateForm.useTagR" :disabled="!generatorClient().limits.supportsI1I5">
                <span>Random bytes &lt;r&gt;<small>Add random byte padding.</small>
                </span>
                </label>
                <label class="awg-generator-toggle">
                <input type="checkbox" v-model="generateForm.useTagRC" :disabled="!generatorClient().limits.supportsCpsTagRC || !generatorClient().limits.supportsI1I5">
                <span>Random characters &lt;rc&gt;<small>Add random text characters.</small>
                </span>
                </label>
                <label class="awg-generator-toggle">
                <input type="checkbox" v-model="generateForm.useTagRD" :disabled="!generatorClient().limits.supportsCpsTagRD || !generatorClient().limits.supportsI1I5">
                <span>Random digits &lt;rd&gt;<small>Add random decimal digits.</small>
                </span>
                </label>
                </div>
                <p v-if="!generatorClient().limits.supportsI1I5" class="awg-generator-hint">This client does not send I1–I5. CPS settings have no effect.</p>
                </details>
                <details class="awg-generator-section">
                <summary>Junk &amp; Performance</summary>
                <div class="awg-generator-grid">
                <div class="awg-generator-field">
                <label>CPS packet size budget (bytes)</label>
                <input v-model.number="generateForm.mtu" type="number" min="576" max="9000" class="awg-generator-control border border-gray-300 dark:border-neutral-500 dark:bg-neutral-600 dark:text-neutral-100 rounded px-3 py-2 text-sm">
                <p class="awg-generator-hint">Used to size generated CPS packets and saved as template metadata. Does not set the interface MTU.</p>
                </div>
                <div class="awg-generator-field">
                <label>Junk level</label>
                <input v-model.number="generateForm.junkLevel" type="number" min="0" max="128" class="awg-generator-control border border-gray-300 dark:border-neutral-500 dark:bg-neutral-600 dark:text-neutral-100 rounded px-3 py-2 text-sm">
                <p class="awg-generator-hint">0 disables the junk train unless extreme mode is enabled. Recommended: 3–7.</p>
                </div>
                <div class="awg-generator-field">
                <label>Failed attempts</label>
                <input v-model.number="generateForm.iterCount" type="number" min="0" max="1000" class="awg-generator-control border border-gray-300 dark:border-neutral-500 dark:bg-neutral-600 dark:text-neutral-100 rounded px-3 py-2 text-sm">
                <p class="awg-generator-hint">More than three failed attempts strengthens CPS padding.</p>
                </div>
                </div>
                <label class="awg-generator-toggle">
                <input type="checkbox" v-model="generateForm.routerMode" :disabled="false">
                <span>Router mode<small>Reduce junk sizes and count; send only I1.</small>
                </span>
                </label>
                <label class="awg-generator-toggle">
                <input type="checkbox" v-model="generateForm.useExtremeMax" :disabled="false">
                <span>Extreme mode<small>Use higher ceilings within the selected client limits.</small>
                </span>
                </label>
                </details>
                <details v-if="generateForm.protocolVersion === '3.1'" class="awg-generator-section">
                <summary>AWG 3.1</summary>
                <div class="awg-generator-grid">
                <label class="awg-generator-toggle">
                <input type="checkbox" v-model="generateForm.useHeaderProtection" :disabled="false">
                <span>Header protection<small>Generate a shared ChaCha20 key; S1–S4 remain at least 12.</small>
                </span>
                </label>
                <label class="awg-generator-toggle">
                <input type="checkbox" v-model="generateForm.useContentPadding" :disabled="false">
                <span>Content padding<small>Randomize additional transport padding.</small>
                </span>
                </label>
                <label class="awg-generator-toggle">
                <input type="checkbox" v-model="generateForm.useRandomTimings" :disabled="false">
                <span>Random timings<small>Generate coordinated protocol timer ranges.</small>
                </span>
                </label>
                <label class="awg-generator-toggle">
                <input type="checkbox" v-model="generateForm.useRandomTrailers" :disabled="false">
                <span>Random trailers<small>Append random packet tails; a smaller MTU is recommended.</small>
                </span>
                </label>
                <label class="awg-generator-toggle">
                <input type="checkbox" v-model="generateForm.useDisableCookies" :disabled="false">
                <span>Disable cookies<small>Can disrupt NAT keepalive under load; off by default.</small>
                </span>
                </label>
                <label class="awg-generator-toggle">
                <input type="checkbox" v-model="generateForm.useNarrowH" :disabled="false">
                <span>Narrow H ranges<small>Limit header windows to reduce trailer-related packet loss.</small>
                </span>
                </label>
                </div>
                <div v-if="generateForm.useHeaderProtection &amp;&amp; generateForm.useRandomTrailers" class="awg-generator-grid">
                <label class="awg-generator-toggle">
                <input type="checkbox" v-model="generateForm.useDisableH" :disabled="false">
                <span>Use H1–H4 = 1–4<small>Header protection encrypts these values; avoids range-related packet loss.</small>
                </span>
                </label>
                <label class="awg-generator-toggle">
                <input type="checkbox" v-model="generateForm.useSameS" :disabled="false">
                <span>Use equal S1–S4<small>Draw one padding value within all applicable limits.</small>
                </span>
                </label>
                </div>
                </details>
                </fieldset>
              <div v-if="generatedResult" class="awg-generator-preview text-xs font-mono" aria-live="polite">
                <p class="font-sans mb-2">AWG {{ generatedResult.protocolVersion }} · {{ generatedResult.resolvedProfile }} · CPS packet size budget {{ generatedResult.mtu }} bytes</p>
                <div v-for="(value, key) in generatedParams" :key="key" class="awg-generator-value"><strong>{{ key }}:</strong> {{ value }}</div>
                <ul v-if="generatedResult.warnings.length" class="awg-generator-warnings font-sans"><li v-for="warning in generatedResult.warnings" :key="warning">{{ warning }}</li></ul>
              </div>
              <div v-if="generatedParams" class="awg-generator-save">
                <label for="generated-template-name" class="text-sm font-medium">Template name</label>
                <input v-model="generateForm.saveName" :disabled="generatingParams || savingGeneratedTemplate" id="generated-template-name" type="text" placeholder="Template name..." autocomplete="off" class="w-full border border-gray-300 dark:border-neutral-500 dark:bg-neutral-600 dark:text-neutral-100 rounded px-3 py-2 text-sm">
                <div class="awg-generator-actions">
                  <button type="button" @click="useGeneratedInForm()" :disabled="generatingParams || savingGeneratedTemplate" class="py-2 border border-purple-400 text-purple-600 dark:text-purple-400 dark:border-purple-500 rounded text-sm transition">Edit details</button>
                  <button type="button" @click="saveGeneratedTemplate()" :disabled="!generateForm.saveName.trim() || generatingParams || savingGeneratedTemplate" class="py-2 bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white rounded text-sm font-medium transition modal-action modal-action-save">{{ savingGeneratedTemplate ? 'Saving...' : 'Save & Close' }}</button>
                </div>
              </div>
            </div>
            <div class="awg-generator-footer">
              <button type="button" @click="generateParams()" :disabled="generatingParams || savingGeneratedTemplate"
                class="w-full py-2 bg-yellow-500 hover:bg-yellow-600 disabled:opacity-60 text-white rounded font-medium text-sm transition flex items-center justify-center gap-2"
                style="min-height:42px;">
                <svg v-if="generatingParams" class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/>
                </svg>
                <svg v-else class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z"/>
                </svg>
                {{ generatingParams ? 'Generating...' : (generatedParams ? 'Regenerate profile' : 'Generate profile') }}
              </button>
            </div>
          </div>
        </div>
</template>
