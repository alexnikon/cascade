<script setup>
import { computed, ref } from 'vue';
import { contentSelectDirective } from '../../../www/js/select-width.js';

defineOptions({ compatConfig: { MODE: 3 } });
const props = defineProps({
  form: { type: Object, required: true },
  editMode: Boolean,
  hostAndNetworkAliases: { type: Array, required: true },
  portAliases: { type: Array, required: true },
  countries: { type: Array, required: true },
  theme: { type: String, required: true },
  hasGenerationSource: { type: Function, required: true },
  generating: Boolean,
  generationStatus: Object,
});
const emit = defineEmits(['cancel', 'save', 'generate', 'upload']);

const vContentSelect = {
  mounted: contentSelectDirective.inserted,
  updated: contentSelectDirective.componentUpdated,
  unmounted: contentSelectDirective.unbind,
};
const entryPlaceholder = computed(() => {
  if (props.editMode) return undefined;
  return props.form.type === 'host' ? '192.168.1.1\n10.0.0.5' : '10.0.0.0/8\n192.168.0.0/16';
});
const domainPlaceholder = computed(() => props.editMode
  ? 'youtube.com\nwww.youtube.com'
  : 'youtube.com\nwww.youtube.com\n*.googlevideo.com\n*.ytimg.com');
const showAutoRefresh = computed(() => {
  const { form, editMode } = props;
  const hasSource = props.hasGenerationSource(form);
  return editMode ? Boolean(form.generatorOpts) || hasSource : hasSource && !form.file && !form.ipsetEntries.trim();
});

function countryLabel(country) {
  return country ? `${country.name} (${country.code})` : '';
}

function selectedCountry() {
  const code = props.form.genCountry.toUpperCase();
  return props.countries.find(country => country.code === code);
}

const countrySearch = ref(countryLabel(selectedCountry()));
const showCountryDrop = ref(false);
const filteredCountries = computed(() => {
  const query = countrySearch.value.trim().toLowerCase();
  if (!query) return props.countries;
  return props.countries.filter(country => country.name.toLowerCase().startsWith(query) || country.code.toLowerCase().startsWith(query));
});

function openCountryPicker() {
  countrySearch.value = countryLabel(selectedCountry());
  showCountryDrop.value = true;
}

function selectCountry(country) {
  props.form.genCountry = country.code;
  countrySearch.value = countryLabel(country);
  showCountryDrop.value = false;
}

function chooseFile(event) {
  props.form.file = event.target.files[0] || null;
  event.target.value = '';
}

function replaceFile(event) {
  const file = event.target.files[0];
  if (file) emit('upload', file);
  event.target.value = '';
}
</script>

<template>
<div class="modal-overlay">
  <div class="bg-white dark:bg-neutral-700 modal-panel modal-panel-540 form-settings-modal">
    <div class="modal-header dark:border-neutral-600">
      <h2 class="text-xl font-medium dark:text-neutral-200">{{ editMode ? 'Edit Alias' : 'Create Alias' }}</h2>
    </div>
    <div class="modal-body">
      <!-- Name -->
      <div>
        <label class="text-sm font-medium dark:text-neutral-300">Name *</label>
        <input v-model="form.name" type="text" :placeholder="editMode ? undefined : 'e.g. russian_ips'"
          class="w-full border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm mt-1" />
      </div>
      <!-- Description -->
      <div>
        <label class="text-sm font-medium dark:text-neutral-300">Description</label>
        <input v-model="form.description" type="text" :placeholder="editMode ? undefined : 'Optional'"
          class="w-full border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm mt-1" />
      </div>
      <!-- Type -->
      <div>
        <label class="text-sm font-medium dark:text-neutral-300">Type</label>
        <div v-if="editMode" class="mt-1">
          <span class="ui-badge text-xs font-semibold rounded px-2 py-1"
            :class="'alias-badge-' + form.type">
            {{ form.type }}
          </span>
          <span class="text-xs text-gray-400 dark:text-neutral-500 ml-2">Type cannot be changed after creation</span>
        </div>
        <select v-else v-content-select v-model="form.type"
          class="w-full border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm mt-1">
          <option value="host">Host — list of single IP addresses</option>
          <option value="network">Network — list of CIDR prefixes</option>
          <option value="domain">Domain — DNS names resolved into a live ipset</option>
          <option value="ipset">ipset — large kernel set (upload file or generate)</option>
          <option value="client-group">Client Group — ipset auto-managed by peer membership</option>
          <option value="group">Group — combines multiple host/network aliases</option>
          <option value="port">Port — list of protocol:port entries</option>
          <option value="port-group">Port Group — combines multiple port aliases</option>
        </select>
      </div>
      <!-- Rate limits (client-group) -->
      <div v-if="form.type === 'client-group'" class="form-pair">
        <div>
          <label class="text-sm font-medium dark:text-neutral-300">Download limit <span class="text-gray-400 font-normal">(Kb/s, 0=unlimited)</span></label>
          <input v-model.number="form.rateDown" type="number" min="0" placeholder="0"
            class="w-full border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm mt-1">
        </div>
        <div style="flex:1;">
          <label class="text-sm font-medium dark:text-neutral-300">Upload limit <span class="text-gray-400 font-normal">(Kb/s, 0=unlimited)</span></label>
          <input v-model.number="form.rateUp" type="number" min="0" placeholder="0"
            class="w-full border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm mt-1">
        </div>
      </div>
      <!-- Entries (host/network) -->
      <div v-if="form.type === 'host' || form.type === 'network'">
        <label class="text-sm font-medium dark:text-neutral-300">Entries (one per line)</label>
        <textarea v-model="form.entries" :rows="editMode ? 6 : 5"
          :placeholder="entryPlaceholder"
          class="w-full border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm mt-1 font-mono"></textarea>
      </div>
      <!-- Port entries -->
      <div v-if="form.type === 'port'">
        <label class="text-sm font-medium dark:text-neutral-300">Port Entries (one per line)</label>
        <textarea v-model="form.entries" :rows="editMode ? 6 : 5"
          placeholder="tcp:443&#10;udp:53&#10;tcp:8080-8090&#10;any:80"
          class="w-full border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm mt-1 font-mono"></textarea>
        <p class="text-xs text-gray-400 dark:text-neutral-500 mt-1">Format: <code>tcp:PORT</code>, <code>udp:PORT</code>, <code>any:PORT</code>, ranges like <code>tcp:8080-8090</code></p>
      </div>
      <!-- Domain entries -->
      <div v-if="form.type === 'domain'">
        <label class="text-sm font-medium dark:text-neutral-300">Domains (one per line)</label>
        <textarea v-model="form.entries" rows="6"
          :placeholder="domainPlaceholder"
          class="w-full border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm mt-1 font-mono"></textarea>
        <p v-if="editMode" class="text-xs text-gray-400 dark:text-neutral-500 mt-1">
          Saving re-resolves immediately. The kernel ipset keeps its name, so firewall rules referencing this alias are unaffected.
          Suffixes such as *.example.com are learned through Cascade DNS.
        </p>
        <p v-else class="text-xs text-gray-400 dark:text-neutral-500 mt-1">
          Each name is resolved in the background (A + AAAA) into a kernel ipset that firewall rules match on.
          Entries expire by DNS TTL. Suffixes such as <code>*.example.com</code> are learned from client DNS responses when Use Cascade DNS is enabled. The apex must be listed separately.
        </p>
      </div>
      <!-- Group: member checklist -->
      <div v-if="form.type === 'group'">
        <label class="text-sm font-medium dark:text-neutral-300">Members (host/network aliases)</label>
        <div v-if="hostAndNetworkAliases.length === 0" class="text-sm text-gray-400 dark:text-neutral-500 mt-1">
          {{ editMode ? 'No host/network aliases available.' : 'No host/network aliases yet. Create them first.' }}
        </div>
        <div v-else class="mt-1 rounded" :style="{ maxHeight: editMode ? '220px' : '180px' }"
          style="border:1px solid var(--light-control-border, #d1d5db); overflow-y:auto;">
          <label v-for="a in hostAndNetworkAliases" :key="a.id"
            class="flex items-center gap-3 text-sm dark:text-neutral-300 cursor-pointer"
            style="padding:8px 12px; border-bottom:1px solid rgba(0,0,0,0.06);">
            <input type="checkbox" :value="a.id" v-model="form.memberIds" />
            <span class="font-medium">{{ a.name }}</span>
            <span class="text-xs text-gray-400 dark:text-neutral-500">{{ a.type }} · {{ a.entryCount }} entries</span>
          </label>
        </div>
      </div>
      <!-- Port-Group: member checklist -->
      <div v-if="form.type === 'port-group'">
        <label class="text-sm font-medium dark:text-neutral-300">Members (port aliases)</label>
        <div v-if="portAliases.length === 0" class="text-sm text-gray-400 dark:text-neutral-500 mt-1">
          {{ editMode ? 'No port aliases available.' : 'No port aliases yet. Create them first (type: Port).' }}
        </div>
        <div v-else class="mt-1 rounded" :style="{ maxHeight: editMode ? '220px' : '180px' }"
          style="border:1px solid var(--light-control-border, #d1d5db); overflow-y:auto;">
          <label v-for="a in portAliases" :key="a.id"
            class="flex items-center gap-3 text-sm dark:text-neutral-300 cursor-pointer"
            style="padding:8px 12px; border-bottom:1px solid rgba(0,0,0,0.06);">
            <input type="checkbox" :value="a.id" v-model="form.memberIds" />
            <span class="font-medium">{{ a.name }}</span>
            <span class="text-xs text-gray-400 dark:text-neutral-500">{{ a.entryCount }} entries</span>
          </label>
        </div>
      </div>
      <!-- ipset: manual CIDR entry (like network type) -->
      <div v-if="!editMode && form.type === 'ipset'" class="bg-gray-50 dark:bg-neutral-600 rounded-lg" style="padding:12px; margin-bottom:8px;">
        <p class="text-sm font-medium dark:text-neutral-300 mb-2">
          Enter CIDRs manually
          <span class="text-gray-400 dark:text-neutral-500 font-normal">(optional — one per line)</span>
        </p>
        <textarea v-model="form.ipsetEntries" rows="4"
          placeholder="10.0.0.0/8&#10;192.168.1.0/24&#10;172.16.0.0/12"
          class="w-full border border-gray-300 dark:border-neutral-500 dark:bg-neutral-600 dark:text-neutral-100 rounded px-3 py-2 text-sm font-mono"></textarea>
        <p class="text-xs text-gray-400 dark:text-neutral-500" style="margin-top:4px;">
          Takes priority over file upload. Leave empty to use file or generate instead.
        </p>
      </div>

      <!-- ipset: upload file -->
      <div v-if="!editMode && form.type === 'ipset'" class="bg-gray-50 dark:bg-neutral-600 rounded-lg" style="padding:12px; margin-bottom:8px;">
        <p class="text-sm font-medium dark:text-neutral-300 mb-2">Upload from file <span class="text-gray-400 dark:text-neutral-500 font-normal">(optional — one CIDR per line)</span></p>
        <label class="inline-flex items-center gap-2 bg-white dark:bg-neutral-500 border border-gray-300 dark:border-neutral-400 text-gray-700 dark:text-neutral-200 rounded px-3 py-2 text-sm cursor-pointer transition"
          style="width:100%;">
          <svg class="w-4 h-4 flex-shrink-0" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"/>
          </svg>
          <span v-if="!form.file" class="text-gray-400 dark:text-neutral-400">Choose CIDR file (.txt, .lst…)</span>
          <span v-else class="truncate">{{ form.file.name }}</span>
          <input type="file" class="hidden" accept=".txt,.cidr,.lst,.csv"
            @change="chooseFile">
        </label>
        <button v-if="form.file" @click="form.file = null"
          class="button-danger text-xs mt-1"
          style="border:none; cursor:pointer; padding:0;">
          ✕ Remove
        </button>
      </div>

      <!-- ipset: generate from internet -->
      <div v-if="form.type === 'ipset'" class="bg-gray-50 dark:bg-neutral-600 rounded-lg"
        :class="{ 'ipset-create-generator': !editMode }" :style="editMode ? { padding: '12px' } : undefined">
        <p class="text-sm font-medium dark:text-neutral-300" :class="{ 'mb-2': editMode }">
          {{ editMode ? 'Regenerate prefixes' : 'Generate after creation (optional)' }}
        </p>
        <select v-content-select v-model="form.genSource" :class="{ 'mb-2': editMode }"
          class="w-full border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm">
          <option value="country">By Country</option>
          <option value="asn">By ASN</option>
          <option value="asn-list">By ASN List</option>
        </select>
        <div v-if="form.genSource === 'country'" style="position:relative;" :class="{ 'mb-2': editMode }">
          <input
            v-model="countrySearch"
            @focus="openCountryPicker"
            @input="showCountryDrop = true"
            @blur="showCountryDrop = false"
            type="text"
            placeholder="Search country…"
            class="w-full border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm"
            autocomplete="off">
          <div v-if="showCountryDrop"
            :style="'position:absolute;z-index:200;top:100%;left:0;right:0;max-height:200px;overflow-y:auto;border-radius:4px;box-shadow:0 4px 6px rgba(0,0,0,.15);' + (theme==='dark' ? 'background:var(--surface-inset);border:1px solid #525252;' : 'background:#fff;border:1px solid var(--light-control-border, #d1d5db);')">
            <div v-if="filteredCountries.length === 0"
              style="padding:8px 12px;font-size:13px;color:#9ca3af;">No results</div>
            <div v-for="c in filteredCountries" :key="c.code"
              @mousedown.prevent="selectCountry(c)"
              :style="'padding:6px 12px;font-size:13px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;' + (theme==='dark' ? 'color:#e5e5e5;' : 'color:#111827;')">
              <span>{{ c.name }}</span>
              <span :style="'font-family:monospace;font-size:11px;margin-left:8px;' + (theme==='dark' ? 'color:#a3a3a3;' : 'color:#6b7280;')">{{ c.code }}</span>
            </div>
          </div>
        </div>
        <input v-if="form.genSource === 'asn'" v-model="form.genAsn" :class="{ 'mb-2': editMode }"
          type="text" placeholder="AS12345"
          class="w-full border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm font-mono" />
        <input v-if="form.genSource === 'asn-list'" v-model="form.genAsnList" :class="{ 'mb-2': editMode }"
          type="text" placeholder="12345,20485,3216"
          class="w-full border border-gray-300 dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-100 rounded px-3 py-2 text-sm font-mono" />
        <div v-if="showAutoRefresh"
          :class="editMode ? 'flex flex-wrap items-center gap-2 my-2' : 'ipset-refresh-options'">
          <label class="inline-flex items-center gap-2 text-sm">
            <input type="checkbox" v-model="form.autoRefreshEnabled">
            Auto-refresh
          </label>
          <select v-if="form.autoRefreshEnabled" v-content-select v-model.number="form.autoRefreshDays"
            aria-label="Auto-refresh interval" class="border border-gray-300 dark:border-neutral-500 rounded px-3 py-2 text-sm">
            <option :value="1">1 day</option>
            <option :value="3">3 days</option>
            <option :value="7">1 week</option>
            <option :value="30">1 month</option>
          </select>
        </div>
        <p v-if="!editMode" class="text-xs text-gray-400 dark:text-neutral-500">Generation runs in background (~30-60s via RIPEstat API)</p>
        <template v-else>
          <button @click="$emit('generate')"
            :disabled="generating"
            class="bg-purple-600 text-white rounded px-3 py-2 text-sm font-medium transition"
            :style="generating ? 'opacity:0.6;cursor:not-allowed;' : ''">
            {{ generating ? 'Generating...' : 'Generate Now' }}
          </button>
          <div v-if="generating && generationStatus" class="text-xs text-gray-500 dark:text-neutral-400 mt-1">
            Status: {{ generationStatus.status }}
            <span v-if="generationStatus.entryCount"> — {{ generationStatus.entryCount }} entries</span>
          </div>
          <!-- Manual CIDR entry or upload (depending on set size) -->
          <div style="margin-top:12px; border-top:1px solid rgba(0,0,0,0.1); padding-top:12px;">

            <!-- Small set (≤200, no generatorOpts): show editable textarea -->
            <div v-if="!form.generatorOpts && form.entryCount <= 200">
              <p class="text-sm font-medium dark:text-neutral-300 mb-1">
                CIDRs
                <span class="text-gray-400 dark:text-neutral-500 font-normal">(edit and Save to apply)</span>
              </p>
              <div v-if="form.ipsetEntriesLoading" class="text-xs text-gray-400 dark:text-neutral-500 py-2">Loading…</div>
              <textarea v-else v-model="form.ipsetEntries" rows="6"
                placeholder="10.0.0.0/8&#10;192.168.1.0/24"
                class="w-full border border-gray-300 dark:border-neutral-500 dark:bg-neutral-600 dark:text-neutral-100 rounded px-3 py-2 text-sm font-mono"></textarea>
              <p class="text-xs text-gray-400 dark:text-neutral-500" style="margin-top:4px;">
                One CIDR per line. Saving replaces the entire set.
              </p>
            </div>

            <!-- Large set or generated: show count + download + upload -->
            <div v-else>
              <p class="text-sm font-medium dark:text-neutral-300 mb-2">
                Contains <strong>{{ form.entryCount }}</strong> entries
                <span v-if="form.generatorOpts" class="text-gray-400 dark:text-neutral-500 font-normal">(generated)</span>
              </p>
              <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                <label class="inline-block bg-gray-200 dark:bg-neutral-500 text-gray-700 dark:text-neutral-200 rounded px-3 py-2 text-sm font-medium cursor-pointer transition">
                  📂 Replace from file
                  <input type="file" class="hidden" accept=".txt,.cidr,.lst,.csv"
                    @change="replaceFile">
                </label>
              </div>
              <p class="text-xs text-gray-400 dark:text-neutral-500" style="margin-top:4px;">
                Upload a new file to replace all entries. One CIDR per line.
              </p>
            </div>

          </div>
        </template>
      </div>
    </div>
    <div class="modal-footer dark:border-neutral-600">
      <button @click="$emit('cancel')"
        class="bg-gray-200 dark:bg-neutral-600 text-gray-700 dark:text-neutral-200 rounded-lg font-medium text-sm btn modal-action modal-action-cancel">
        Cancel
      </button>
      <button @click="$emit('save')"
        class="bg-blue-600 text-white rounded-lg font-medium text-sm btn"
        :class="{ 'modal-action modal-action-save': editMode }">
        {{ editMode ? 'Save' : 'Create' }}
      </button>
    </div>
  </div>
</div>
</template>
