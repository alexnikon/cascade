<script setup>
defineOptions({ compatConfig: { MODE: 3 } });
defineProps([
  'doImportConf', 'doImportInterface', 'onBackupFileSelected', 'onConfFileSelected',
]);
const importBackupForm = defineModel('importBackupForm');
const importBackupTab = defineModel('importBackupTab');
const importConfForm = defineModel('importConfForm');
const importConfMode = defineModel('importConfMode');
const importConfWarning = defineModel('importConfWarning');
const showImportBackup = defineModel('showImportBackup');
</script>

<template>
        <div v-if="showImportBackup" class="modal-overlay">
          <div class="bg-white dark:bg-neutral-700 flex flex-col modal-panel modal-panel-md">
            <div class="modal-header">
              <h3 class="text-lg font-semibold dark:text-neutral-200">Import Interface</h3>
            </div>
            <!-- Tab bar -->
            <div class="interface-import-tabs" role="group" aria-label="Import format">
              <button @click="importBackupTab = 'cascade'; importBackupForm = { json:'', listenPort:'', fileName:'' }"
                class="interface-transfer-tab" :aria-pressed="String(importBackupTab === 'cascade')" :class="{ 'is-active': importBackupTab === 'cascade' }">
                Cascade Export
              </button>
              <button @click="importBackupTab = 'conf'; importConfForm = { name:'', conf:'', fileName:'' }; importConfWarning = ''"
                class="interface-transfer-tab" :aria-pressed="String(importBackupTab === 'conf')" :class="{ 'is-active': importBackupTab === 'conf' }">
                WG/AWG .conf
              </button>
            </div>

            <!-- ── Cascade export body ── -->
            <div v-if="importBackupTab !== 'conf'" class="modal-body" style="display:flex;flex-direction:column;gap:16px;">
              <!-- File picker -->
              <div>
                <label class="block text-sm font-medium text-gray-700 dark:text-neutral-300 mb-1">
                  <span>Cascade export file (.json)</span>
                </label>
                <div class="interface-file-row">
                  <label class="interface-file-button" role="button" tabindex="0"
                    @keydown.enter.prevent="$refs.interfaceJsonFileInput.click()"
                    @keydown.space.prevent="$refs.interfaceJsonFileInput.click()">
                    Browse…
                    <input ref="interfaceJsonFileInput" type="file" accept=".json,application/json"
                      @change="onBackupFileSelected($event)"
                      class="hidden">
                  </label>
                  <span class="interface-file-name text-sm text-gray-500 dark:text-neutral-400">
                    {{ importBackupForm.fileName || 'No file chosen' }}
                  </span>
                </div>
              </div>
              <!-- Listen port -->
              <div>
                <label class="block text-sm font-medium text-gray-700 dark:text-neutral-300 mb-1">
                  UDP Listen Port
                </label>
                <input v-model="importBackupForm.listenPort" type="number" min="1" max="65535"
                  placeholder="e.g. 51820"
                  class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
                <p class="text-xs text-gray-400 dark:text-neutral-500 mt-1">
                  Must not conflict with existing interfaces.
                </p>
              </div>
              <!-- Hint -->
              <div
                class="interface-transfer-notice interface-transfer-success">
                Restores an interface previously exported via the <strong>Export</strong> button.
                Server and peer keys are preserved — existing client configs remain valid.
              </div>
            </div>

            <!-- ── WG/AWG .conf body ── -->
            <div v-if="importBackupTab === 'conf'" class="modal-body" style="display:flex;flex-direction:column;gap:14px;">
              <!-- Mode toggle -->
              <div class="interface-import-modes" role="group" aria-label="Interface role">
                <button @click="importConfMode = 'server'"
                  class="interface-transfer-tab" :aria-pressed="String(importConfMode === 'server')" :class="{ 'is-active': importConfMode === 'server' }">
                  Client Hub
                </button>
                <button @click="importConfMode = 'uplink'"
                  class="interface-transfer-tab" :aria-pressed="String(importConfMode === 'uplink')" :class="{ 'is-active': importConfMode === 'uplink' }">
                  Uplink (S2S)
                </button>
              </div>
              <div v-if="importConfMode === 'server'" class="interface-transfer-notice interface-transfer-success">
                Creates a server interface. [Peer] sections are imported as clients.
              </div>
              <div v-else class="interface-transfer-notice interface-transfer-info">
                Creates an uplink interface connecting out to a remote server. Routing table is not modified.
              </div>
              <div v-if="importConfWarning" class="interface-transfer-notice interface-transfer-warning">
                ⚠ {{ importConfWarning }}
              </div>
              <!-- Name -->
              <div>
                <label class="block text-sm font-medium text-gray-700 dark:text-neutral-300 mb-1">
                  Name <span class="text-red-500">*</span>
                </label>
                <input v-model="importConfForm.name" type="text"
                  :placeholder="importConfMode === 'server' ? 'e.g. Main VPN' : 'e.g. NL Uplink'"
                  class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200">
              </div>
              <!-- File + textarea -->
              <div>
                <label class="block text-sm font-medium text-gray-700 dark:text-neutral-300 mb-1">
                  Config (.conf) <span class="text-red-500">*</span>
                </label>
                <input type="file" ref="confFileInput" accept=".conf,.txt"
                  style="display:none;" @change="onConfFileSelected">
                <div class="interface-file-row mb-2">
                  <button @click="$refs.confFileInput.click()"
                    class="interface-file-button" type="button">
                    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M8 12l4 4 4-4M12 4v12"/>
                    </svg>
                    Browse…
                  </button>
                  <span v-if="importConfForm.fileName" class="interface-file-name text-sm text-gray-500 dark:text-neutral-400">
                    {{ importConfForm.fileName }}
                  </span>
                </div>
                <textarea v-model="importConfForm.conf" rows="9"
                  :placeholder="importConfMode === 'server'
                    ? '[Interface]\nPrivateKey = ...\nAddress = 10.8.0.1/24\nListenPort = 51820\n\n[Peer]\nPublicKey = ...\nAllowedIPs = 10.8.0.2/32'
                    : '[Interface]\nPrivateKey = ...\nAddress = 10.8.0.5/24\n\n[Peer]\nPublicKey = ...\nEndpoint = vpn.example.com:51820\nAllowedIPs = 0.0.0.0/0'"
                  class="w-full px-3 py-2 border rounded font-mono text-xs dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200"
                  style="resize:vertical;"></textarea>
                <p class="text-xs text-gray-400 dark:text-neutral-500 mt-1">
				  AWG 2.0 or AWG 3.1 is detected from the interface markers automatically.
                </p>
              </div>
            </div>

            <div class="modal-footer">
              <button @click="showImportBackup = false"
                class="px-4 py-2 border border-gray-300 dark:border-neutral-500 rounded dark:text-neutral-200 transition modal-action modal-action-cancel">
                Cancel
              </button>
              <button v-if="importBackupTab === 'cascade'" @click="doImportInterface()"
                class="modal-action modal-action-save">
                Restore &amp; Start
              </button>
              <button v-else @click="doImportConf()"
                class="modal-action modal-action-save">
                Import &amp; Start
              </button>
            </div>
          </div>
        </div>
</template>
