<script setup>
defineProps([
  'theme', 'wizardS2S', 'wizardS2SAddRemote', 'wizardS2SApply', 'wizardS2SAutoNames',
  'wizardS2SClientIfaces', 'wizardS2SIfaceSubnet', 'wizardS2SInit', 'wizardS2SLoadEgress',
  'wizardS2SOnNameChange', 'wizardS2SToggleIface',
]);
const activeInterfaceId = defineModel('activeInterfaceId');
const activePage = defineModel('activePage');
</script>

<template>
<div class="dark:text-neutral-200" style="max-width:720px; margin:0 auto; padding:24px 16px;">

  <!-- Header -->
  <h2 class="text-xl font-bold dark:text-white" style="margin-bottom:4px;">Cascade ↔ Cascade S2S</h2>
  <p class="text-sm text-gray-500 dark:text-neutral-400" style="margin-bottom:24px;">
    Create a bidirectional WireGuard tunnel between two Cascade instances and configure routing automatically.
  </p>

  <!-- Step progress bar -->
  <div class="wizard-stepper" style="display:flex; align-items:center; margin-bottom:28px; gap:0;">
    <template v-for="(st, i) in ['Remote','Source','Destination','Options','Apply']" :key="i">
      <div style="display:flex; align-items:center; gap:6px; cursor:pointer;"
           @click="wizardS2S.step > i+1 && !wizardS2S.applying ? wizardS2S.step = i+1 : null">
        <div style="width:28px; height:28px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:0.8rem; font-weight:700; flex-shrink:0;"
             :style="wizardS2S.step === i+1 ? 'background:#3b82f6;color:#fff;' : wizardS2S.step > i+1 ? 'background:#10b981;color:#fff;' : 'background:var(--light-control-border, #d1d5db);color:#6b7280;'">
          <svg v-if="wizardS2S.step > i+1" xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>
          <span v-else>{{ i+1 }}</span>
        </div>
        <span class="text-sm font-medium" :style="wizardS2S.step === i+1 ? 'color:#3b82f6;' : ''">{{ st }}</span>
      </div>
      <div v-if="i < 4" style="flex:1; height:2px; background:var(--light-divider, #e5e7eb); margin:0 6px; min-width:12px;"></div>
    </template>
  </div>

  <!-- ── Step 1: Remote ──────────────────────────────────────────────── -->
  <div v-if="wizardS2S.step === 1">
    <h3 class="text-base font-semibold dark:text-white" style="margin-bottom:14px;">Select remote Cascade</h3>

    <!-- Remotes list -->
    <div v-if="wizardS2S.remotes.length > 0" style="margin-bottom:16px;">
      <div v-for="r in wizardS2S.remotes" :key="r.id"
           @click="wizardS2S.remoteId = r.id; wizardS2SAutoNames()"
           style="display:flex; align-items:center; gap:12px; padding:12px 16px; border-radius:8px; cursor:pointer; margin-bottom:8px; border:2px solid transparent;"
           :style="{ border: wizardS2S.remoteId === r.id ? '2px solid #3b82f6' : '2px solid ' + (theme==='dark' ? '#404040' : 'var(--light-divider, #e5e7eb)'), background: theme==='dark' ? 'var(--surface-inset)' : 'var(--light-inset, #f9fafb)' }">
        <div style="width:36px; height:36px; border-radius:50%; background:#3b82f6; display:flex; align-items:center; justify-content:center; color:#fff; font-weight:700; font-size:0.9rem; flex-shrink:0;">
          {{ (r.name || '?')[0].toUpperCase() }}
        </div>
        <div>
          <div class="text-sm font-semibold dark:text-neutral-100">{{ r.name }}</div>
          <div class="text-xs text-gray-400 dark:text-neutral-500">{{ r.url }}</div>
        </div>
        <div style="margin-left:auto;">
          <svg v-if="wizardS2S.remoteId === r.id" xmlns="http://www.w3.org/2000/svg" class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="#3b82f6" stroke-width="3"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>
        </div>
      </div>
    </div>
    <div v-else class="text-sm text-gray-400 dark:text-neutral-500" style="margin-bottom:16px; padding:16px; border-radius:8px; text-align:center;"
         :style="{ background: theme==='dark' ? 'var(--surface-inset)' : 'var(--light-inset, #f9fafb)', border: '1px dashed ' + (theme==='dark' ? '#525252' : 'var(--light-control-border, #d1d5db)') }">
      No remote servers configured yet.
    </div>

    <!-- Add remote -->
    <button v-if="!wizardS2S.showAddRemote" @click="wizardS2S.showAddRemote = true"
            style="padding:8px 16px; border-radius:6px; border:1px dashed #6b7280; cursor:pointer; font-size:0.85rem; background:transparent; margin-bottom:16px;"
            :style="{ color: theme==='dark' ? '#9ca3af' : '#6b7280' }">+ Add remote server</button>

    <div v-if="wizardS2S.showAddRemote"
         style="border-radius:8px; padding:16px; margin-bottom:16px;"
         :style="{ background: theme==='dark' ? 'var(--surface-inset)' : 'var(--light-inset, #f9fafb)', border: '1px solid ' + (theme==='dark' ? '#525252' : 'var(--light-control-border, #d1d5db)') }">
      <div class="text-sm font-medium dark:text-neutral-300" style="margin-bottom:12px;">New remote</div>
      <div style="display:flex; flex-direction:column; gap:8px;">
        <input v-model="wizardS2S.addRemoteName" type="text" placeholder="Name"
               style="border-radius:6px; padding:7px 10px; font-size:0.85rem;"
               :style="{ background: theme==='dark' ? '#1a1a1a' : '#fff', color: theme==='dark' ? '#e5e5e5' : '#111827', border: theme==='dark' ? '1px solid #525252' : '1px solid var(--light-control-border, #d1d5db)' }" />
        <input v-model="wizardS2S.addRemoteURL" type="text" placeholder="URL (e.g. https://vpn.example.com)"
               style="border-radius:6px; padding:7px 10px; font-size:0.85rem;"
               :style="{ background: theme==='dark' ? '#1a1a1a' : '#fff', color: theme==='dark' ? '#e5e5e5' : '#111827', border: theme==='dark' ? '1px solid #525252' : '1px solid var(--light-control-border, #d1d5db)' }" />
        <div style="display:flex; gap:8px;">
          <button @click="wizardS2S.addRemoteMode = 'password'"
                  style="flex:1; padding:6px; border-radius:6px; font-size:0.8rem; cursor:pointer; border:2px solid;"
                  :aria-pressed="wizardS2S.addRemoteMode === 'password'">Login / Password</button>
          <button @click="wizardS2S.addRemoteMode = 'token'"
                  style="flex:1; padding:6px; border-radius:6px; font-size:0.8rem; cursor:pointer; border:2px solid;"
                  :aria-pressed="wizardS2S.addRemoteMode === 'token'">API Token</button>
        </div>
        <template v-if="wizardS2S.addRemoteMode === 'password'">
          <input v-model="wizardS2S.addRemoteUser" type="text" placeholder="Username"
                 style="border-radius:6px; padding:7px 10px; font-size:0.85rem;"
                 :style="{ background: theme==='dark' ? '#1a1a1a' : '#fff', color: theme==='dark' ? '#e5e5e5' : '#111827', border: theme==='dark' ? '1px solid #525252' : '1px solid var(--light-control-border, #d1d5db)' }" />
          <input v-model="wizardS2S.addRemotePass" type="password" placeholder="Password"
                 style="border-radius:6px; padding:7px 10px; font-size:0.85rem;"
                 :style="{ background: theme==='dark' ? '#1a1a1a' : '#fff', color: theme==='dark' ? '#e5e5e5' : '#111827', border: theme==='dark' ? '1px solid #525252' : '1px solid var(--light-control-border, #d1d5db)' }" />
        </template>
        <input v-else v-model="wizardS2S.addRemoteToken" type="text" placeholder="API token (ws_...)"
               style="border-radius:6px; padding:7px 10px; font-size:0.85rem;"
               :style="{ background: theme==='dark' ? '#1a1a1a' : '#fff', color: theme==='dark' ? '#e5e5e5' : '#111827', border: theme==='dark' ? '1px solid #525252' : '1px solid var(--light-control-border, #d1d5db)' }" />
        <label style="display:flex; align-items:center; gap:8px; font-size:0.85rem; cursor:pointer;" class="dark:text-neutral-300">
          <input type="checkbox" v-model="wizardS2S.addRemoteSkipTLS" /> Skip TLS verification (self-signed cert)
        </label>
      </div>
      <div style="display:flex; gap:8px; margin-top:12px;">
        <button @click="wizardS2SAddRemote" :disabled="wizardS2S.addRemoteLoading"
                style="padding:7px 16px; border-radius:6px; border:none; cursor:pointer; font-size:0.85rem; background:#3b82f6; color:#fff; font-weight:600;" class="action-primary">
          {{ wizardS2S.addRemoteLoading ? 'Connecting…' : 'Add' }}
        </button>
        <button @click="wizardS2S.showAddRemote = false"
                style="padding:7px 16px; border-radius:6px; cursor:pointer; font-size:0.85rem; background:transparent;"
                :style="{ border: '1px solid ' + (theme==='dark' ? '#525252' : 'var(--light-control-border, #d1d5db)'), color: theme==='dark' ? '#9ca3af' : '#6b7280' }">Cancel</button>
      </div>
    </div>

    <div style="display:flex; justify-content:flex-end;">
      <button class="action-primary ui-standard-action text-sm" @click="wizardS2S.step = 2"
              :disabled="!wizardS2S.remoteId"
              style="border-radius:8px; border:none; cursor:pointer; font-weight:600; background:#3b82f6; color:#fff;"
              :style="!wizardS2S.remoteId ? 'opacity:0.4;cursor:not-allowed;' : ''">Next →</button>
    </div>
  </div><!-- /step 1 -->

  <!-- ── Step 2: Source ──────────────────────────────────────────────── -->
  <div v-if="wizardS2S.step === 2">
    <h3 class="text-base font-semibold dark:text-white" style="margin-bottom:6px;">Client interfaces (local)</h3>
    <p class="text-sm text-gray-500 dark:text-neutral-400" style="margin-bottom:16px;">Select which interfaces' client subnets will be routed through the S2S tunnel.</p>

    <div v-for="iface in wizardS2SClientIfaces()" :key="iface.id"
         @click="wizardS2SToggleIface(iface.id)"
         style="display:flex; align-items:center; gap:12px; padding:12px 16px; border-radius:8px; cursor:pointer; margin-bottom:8px; border:2px solid;"
         :style="{ borderColor: wizardS2S.selectedIfaceIds.includes(iface.id) ? '#3b82f6' : (theme==='dark' ? '#404040' : 'var(--light-divider, #e5e7eb)'), background: theme==='dark' ? 'var(--surface-inset)' : 'var(--light-inset, #f9fafb)' }">
      <input type="checkbox" :checked="wizardS2S.selectedIfaceIds.includes(iface.id)" @click.stop style="pointer-events:none;" />
      <div>
        <div class="text-sm font-semibold dark:text-neutral-100">{{ iface.name || iface.id }}</div>
        <div class="text-xs text-gray-400 dark:text-neutral-500">{{ iface.address }} — subnet: {{ wizardS2SIfaceSubnet(iface) }}</div>
      </div>
    </div>
    <div v-if="wizardS2SClientIfaces().length === 0"
         class="text-sm text-gray-400 dark:text-neutral-500" style="padding:16px; border-radius:8px; text-align:center; margin-bottom:16px;"
         :style="{ background: theme==='dark' ? 'var(--surface-inset)' : 'var(--light-inset, #f9fafb)', border: '1px dashed ' + (theme==='dark' ? '#525252' : 'var(--light-control-border, #d1d5db)') }">
      No client interfaces. Create one in Interfaces first.
    </div>

    <div style="display:flex; align-items:center; gap:10px; margin-top:16px; margin-bottom:20px; flex-wrap:wrap;">
      <label style="display:flex; align-items:center; gap:8px; font-size:0.85rem; cursor:pointer;" class="dark:text-neutral-300">
        <input type="checkbox" v-model="wizardS2S.createSrcAlias" /> Create source alias
      </label>
      <input v-if="wizardS2S.createSrcAlias" v-model="wizardS2S.srcAliasName" type="text" placeholder="Alias name"
             style="border-radius:6px; padding:6px 10px; font-size:0.85rem; flex:1; min-width:140px;"
             :style="{ background: theme==='dark' ? '#1a1a1a' : '#fff', color: theme==='dark' ? '#e5e5e5' : '#111827', border: theme==='dark' ? '1px solid #525252' : '1px solid var(--light-control-border, #d1d5db)' }" />
    </div>

    <div style="display:flex; justify-content:space-between;">
      <button class="ui-standard-action text-sm" @click="wizardS2S.step = 1" style="border-radius:8px; cursor:pointer; background:transparent;"
              :style="{ border: '1px solid ' + (theme==='dark' ? '#525252' : 'var(--light-control-border, #d1d5db)'), color: theme==='dark' ? '#9ca3af' : '#6b7280' }">← Back</button>
      <button class="action-primary ui-standard-action text-sm" @click="wizardS2S.step = 3" :disabled="!wizardS2S.selectedIfaceIds.length"
              style="border-radius:8px; border:none; cursor:pointer; font-weight:600; background:#3b82f6; color:#fff;">Next →</button>
    </div>
  </div><!-- /step 2 -->

  <!-- ── Step 3: Destination ─────────────────────────────────────────── -->
  <div v-if="wizardS2S.step === 3">
    <h3 class="text-base font-semibold dark:text-white" style="margin-bottom:6px;">Traffic destination</h3>
    <p class="text-sm text-gray-500 dark:text-neutral-400" style="margin-bottom:16px;">Which traffic should be routed through the remote Cascade?</p>

    <div style="display:flex; flex-direction:column; gap:10px; margin-bottom:20px;">
      <label v-for="opt in [{v:'all',l:'All traffic'},{v:'geo',l:'By country (GEO)'},{v:'as',l:'By ASN'}]" :key="opt.v"
             style="display:flex; align-items:flex-start; gap:10px; padding:12px 16px; border-radius:8px; cursor:pointer; border:2px solid;"
             :style="{ borderColor: wizardS2S.dstType === opt.v ? '#3b82f6' : (theme==='dark' ? '#404040' : 'var(--light-divider, #e5e7eb)'), background: theme==='dark' ? '#2a2a2a' : 'var(--light-inset, #f9fafb)' }">
        <input type="radio" :value="opt.v" v-model="wizardS2S.dstType" style="margin-top:2px;" />
        <span class="text-sm font-medium dark:text-neutral-200">{{ opt.l }}</span>
      </label>
    </div>

    <div v-if="wizardS2S.dstType === 'geo'" style="margin-bottom:16px;">
      <label class="text-sm dark:text-neutral-300" style="display:block; margin-bottom:6px;">Countries (comma-separated ISO codes)</label>
      <input v-model="wizardS2S.dstCountriesRaw" type="text" placeholder="e.g. RU,BY,KZ"
             @input="wizardS2S.dstCountries = wizardS2S.dstCountriesRaw.split(',').map(s=>s.trim().toUpperCase()).filter(Boolean)"
             style="width:100%; border-radius:6px; padding:7px 10px; font-size:0.85rem;"
             :style="{ background: theme==='dark' ? '#1a1a1a' : '#fff', color: theme==='dark' ? '#e5e5e5' : '#111827', border: theme==='dark' ? '1px solid #525252' : '1px solid var(--light-control-border, #d1d5db)' }" />
    </div>
    <div v-if="wizardS2S.dstType === 'as'" style="margin-bottom:16px;">
      <label class="text-sm dark:text-neutral-300" style="display:block; margin-bottom:6px;">ASN (e.g. AS12345)</label>
      <input v-model="wizardS2S.dstASN" type="text" placeholder="AS12345"
             style="width:100%; border-radius:6px; padding:7px 10px; font-size:0.85rem;"
             :style="{ background: theme==='dark' ? '#1a1a1a' : '#fff', color: theme==='dark' ? '#e5e5e5' : '#111827', border: theme==='dark' ? '1px solid #525252' : '1px solid var(--light-control-border, #d1d5db)' }" />
    </div>
    <div v-if="wizardS2S.dstType !== 'all'" style="margin-bottom:16px;">
      <label style="display:flex; align-items:center; gap:8px; font-size:0.85rem; cursor:pointer;" class="dark:text-neutral-300">
        <input type="checkbox" v-model="wizardS2S.dstNegate" /> Invert (route everything EXCEPT selected)
      </label>
    </div>

    <div style="display:flex; justify-content:space-between;">
      <button class="ui-standard-action text-sm" @click="wizardS2S.step = 2" style="border-radius:8px; cursor:pointer; background:transparent;"
              :style="{ border: '1px solid ' + (theme==='dark' ? '#525252' : 'var(--light-control-border, #d1d5db)'), color: theme==='dark' ? '#9ca3af' : '#6b7280' }">← Back</button>
      <button class="action-primary ui-standard-action text-sm" @click="wizardS2S.step = 4; wizardS2SLoadEgress()" style="border-radius:8px; border:none; cursor:pointer; font-weight:600; background:#3b82f6; color:#fff;">Next →</button>
    </div>
  </div><!-- /step 3 -->

  <!-- ── Step 4: Options ─────────────────────────────────────────────── -->
  <div v-if="wizardS2S.step === 4">
    <div class="mb-4 text-sm dark:text-neutral-300">
      <label class="block mb-2">Gateway monitoring</label>
      <select v-content-select v-model="wizardS2S.monitorMode" class="w-full p-2 rounded border dark:bg-neutral-700">
        <option value="tunnel">Tunnel peer (default)</option>
        <option value="internet">Internet through remote gateway</option>
      </select>
      <p v-if="wizardS2S.monitorMode !== 'internet'" class="mt-2">ICMP checks the remote tunnel IP.</p>
      <div v-if="wizardS2S.monitorMode === 'internet'" class="mt-3">
        <label class="block">Monitor IPv4 address</label>
        <input v-model="wizardS2S.monitorIP" placeholder="1.1.1.1" class="w-full p-2 mb-2 rounded border dark:bg-neutral-700">
      </div>
      <label class="flex items-center gap-2 mt-3">
        <input type="checkbox" v-model="wizardS2S.httpMonitor">
        HTTP monitoring
      </label>
      <div v-if="wizardS2S.httpMonitor" class="mt-2">
        <label class="block">HTTP URL
          <input type="url" v-model="wizardS2S.httpMonitorURL" placeholder="https://example.com/" class="w-full p-2 mb-2 rounded border dark:bg-neutral-700">
        </label>
        <label class="block">Expected HTTP status
          <input type="number" min="100" max="599" v-model.number="wizardS2S.httpExpectedStatus" class="w-full p-2 mb-2 rounded border dark:bg-neutral-700">
        </label>
        <label class="block">Gateway health
          <select v-content-select v-model="wizardS2S.httpMonitorRule" class="w-full p-2 rounded border dark:bg-neutral-700">
            <option value="any">Any check can succeed</option>
            <option value="all">Both checks must succeed</option>
          </select>
        </label>
      </div>
      <div class="mt-3">
        <label class="block">Remote internet interface</label>
        <select v-content-select v-model="wizardS2S.remoteEgress" class="w-full p-2 rounded border dark:bg-neutral-700">
          <option value="">Select interface</option>
          <option v-for="iface in wizardS2S.remoteEgressInterfaces" :key="iface.name" :value="iface.name">{{ iface.name }}</option>
        </select>
        <button type="button" @click="wizardS2SLoadEgress()" class="mt-2 text-blue-500">Refresh interfaces</button>
        <p v-if="wizardS2S.monitorMode === 'internet' || wizardS2S.httpMonitor" class="mt-2">Creates a NAT rule for the local tunnel address. Setup verifies the selected checks through S2S.</p>
      </div>
    </div>
    <h3 class="text-base font-semibold dark:text-white" style="margin-bottom:16px;">Options</h3>

    <div style="display:flex; flex-direction:column; gap:14px; margin-bottom:24px;">
      <!-- Protocol -->
      <div>
        <label class="text-sm font-medium dark:text-neutral-300" style="display:block; margin-bottom:6px;">S2S protocol</label>
        <div style="display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:8px;">
          <button @click="wizardS2S.protocol = 'wireguard'"
                  style="padding:8px; border-radius:6px; font-size:0.85rem; cursor:pointer; border:2px solid;"
                  :aria-pressed="wizardS2S.protocol === 'wireguard'">WireGuard</button>
          <button @click="wizardS2S.protocol = 'amneziawg-2.0'"
                  style="padding:8px; border-radius:6px; font-size:0.85rem; cursor:pointer; border:2px solid;"
                  :aria-pressed="wizardS2S.protocol === 'amneziawg-2.0'">AWG 2.0</button>
          <button @click="wizardS2S.protocol = 'amneziawg-3.1'"
                  style="padding:8px; border-radius:6px; font-size:0.85rem; cursor:pointer; border:2px solid;"
                  :aria-pressed="wizardS2S.protocol === 'amneziawg-3.1'">AWG 3.1</button>
        </div>
      </div>
      <!-- MSS clamping -->
      <label style="display:flex; align-items:center; gap:10px; cursor:pointer;" class="dark:text-neutral-300">
        <input type="checkbox" v-model="wizardS2S.mssClamp" />
        <span class="text-sm">Enable MSS clamping on S2S interface (recommended)</span>
      </label>
      <!-- Fallback -->
      <div>
        <label class="text-sm font-medium dark:text-neutral-300" style="display:block; margin-bottom:6px;">Fallback when remote is unreachable</label>
        <div style="display:flex; gap:8px;">
          <button @click="wizardS2S.fallback = 'drop'"
                  style="flex:1; padding:7px; border-radius:6px; font-size:0.85rem; cursor:pointer; border:2px solid;"
                  :aria-pressed="wizardS2S.fallback === 'drop'">Drop (secure)</button>
          <button @click="wizardS2S.fallback = 'allow'"
                  style="flex:1; padding:7px; border-radius:6px; font-size:0.85rem; cursor:pointer; border:2px solid;"
                  :aria-pressed="wizardS2S.fallback === 'allow'">Allow (failover)</button>
        </div>
      </div>
      <!-- Names -->
      <div>
        <label class="text-sm font-medium dark:text-neutral-300" style="display:block; margin-bottom:8px;">Generated object names</label>
        <div style="display:flex; flex-direction:column; gap:6px;">
          <div style="display:flex; align-items:center; gap:8px;">
            <span class="text-xs text-gray-400" style="width:130px; flex-shrink:0;">Local S2S iface</span>
            <input v-model="wizardS2S.localIfaceName" @input="wizardS2SOnNameChange" type="text"
                   style="flex:1; border-radius:6px; padding:5px 8px; font-size:0.82rem;"
                   :style="{ background: theme==='dark' ? '#1a1a1a' : '#fff', color: theme==='dark' ? '#e5e5e5' : '#111827', border: theme==='dark' ? '1px solid #525252' : '1px solid var(--light-control-border, #d1d5db)' }" />
          </div>
          <div style="display:flex; align-items:center; gap:8px;">
            <span class="text-xs text-gray-400" style="width:130px; flex-shrink:0;">Remote S2S iface</span>
            <input v-model="wizardS2S.remoteIfaceName" @input="wizardS2S.autoRemoteIfaceName = ''" type="text"
                   style="flex:1; border-radius:6px; padding:5px 8px; font-size:0.82rem;"
                   :style="{ background: theme==='dark' ? '#1a1a1a' : '#fff', color: theme==='dark' ? '#e5e5e5' : '#111827', border: theme==='dark' ? '1px solid #525252' : '1px solid var(--light-control-border, #d1d5db)' }" />
          </div>
          <div v-if="wizardS2S.createSrcAlias" style="display:flex; align-items:center; gap:8px;">
            <span class="text-xs text-gray-400" style="width:130px; flex-shrink:0;">Source alias</span>
            <input v-model="wizardS2S.srcAliasName" type="text"
                   style="flex:1; border-radius:6px; padding:5px 8px; font-size:0.82rem;"
                   :style="{ background: theme==='dark' ? '#1a1a1a' : '#fff', color: theme==='dark' ? '#e5e5e5' : '#111827', border: theme==='dark' ? '1px solid #525252' : '1px solid var(--light-control-border, #d1d5db)' }" />
          </div>
          <div v-if="wizardS2S.dstType !== 'all'" style="display:flex; align-items:center; gap:8px;">
            <span class="text-xs text-gray-400" style="width:130px; flex-shrink:0;">Dest alias</span>
            <input v-model="wizardS2S.dstAliasName" type="text"
                   style="flex:1; border-radius:6px; padding:5px 8px; font-size:0.82rem;"
                   :style="{ background: theme==='dark' ? '#1a1a1a' : '#fff', color: theme==='dark' ? '#e5e5e5' : '#111827', border: theme==='dark' ? '1px solid #525252' : '1px solid var(--light-control-border, #d1d5db)' }" />
          </div>
          <div style="display:flex; align-items:center; gap:8px;">
            <span class="text-xs text-gray-400" style="width:130px; flex-shrink:0;">Gateway</span>
            <input v-model="wizardS2S.gatewayName" type="text"
                   style="flex:1; border-radius:6px; padding:5px 8px; font-size:0.82rem;"
                   :style="{ background: theme==='dark' ? '#1a1a1a' : '#fff', color: theme==='dark' ? '#e5e5e5' : '#111827', border: theme==='dark' ? '1px solid #525252' : '1px solid var(--light-control-border, #d1d5db)' }" />
          </div>
          <div style="display:flex; align-items:center; gap:8px;">
            <span class="text-xs text-gray-400" style="width:130px; flex-shrink:0;">PBR rule</span>
            <input v-model="wizardS2S.fwRuleName" type="text"
                   style="flex:1; border-radius:6px; padding:5px 8px; font-size:0.82rem;"
                   :style="{ background: theme==='dark' ? '#1a1a1a' : '#fff', color: theme==='dark' ? '#e5e5e5' : '#111827', border: theme==='dark' ? '1px solid #525252' : '1px solid var(--light-control-border, #d1d5db)' }" />
          </div>
        </div>
      </div>
    </div>

    <div style="display:flex; justify-content:space-between;">
      <button class="ui-standard-action text-sm" @click="wizardS2S.step = 3" style="border-radius:8px; cursor:pointer; background:transparent;"
              :style="{ border: '1px solid ' + (theme==='dark' ? '#525252' : 'var(--light-control-border, #d1d5db)'), color: theme==='dark' ? '#9ca3af' : '#6b7280' }">← Back</button>
      <button class="action-primary ui-standard-action text-sm" @click="wizardS2S.step = 5; wizardS2SApply()"
              style="border-radius:8px; border:none; cursor:pointer; font-weight:600; background:#10b981; color:#fff;">
        Apply ✓
      </button>
    </div>
  </div><!-- /step 4 -->

  <!-- ── Step 5: Apply ───────────────────────────────────────────────── -->
  <div v-if="wizardS2S.step === 5">
    <div v-if="!wizardS2S.applying && wizardS2S.repairPairs.length" class="mb-4">
      <label for="s2s-repair-pair" class="block text-sm font-semibold mb-2">Existing S2S connection</label>
      <select v-content-select id="s2s-repair-pair" v-model="wizardS2S.repairKey" class="w-full p-2 rounded border dark:bg-neutral-700 mb-2">
        <option disabled value="">Select a tunnel</option>
        <option v-for="pair in wizardS2S.repairPairs" :key="pair.key" :value="pair.key">
          {{ pair.local.name }} ↔ {{ pair.target.name }} ({{ pair.local.address }})
        </option>
      </select>
      <div class="flex gap-2">
        <button type="button" class="ui-standard-action text-sm btn" @click="wizardS2S.step = 4; wizardS2SLoadEgress()">← Back</button>
        <button type="button" class="btn bg-blue-600 text-white" :disabled="!wizardS2S.repairKey"
                @click="wizardS2SApply(wizardS2S.repairKey)">Repair</button>
        <button type="button" class="btn" @click="wizardS2SApply('', true)">Create new tunnel</button>
      </div>
    </div>
    <!-- Title -->
    <h3 v-if="!wizardS2S.done" class="text-base font-semibold dark:text-white" style="margin-bottom:16px;">
      <span v-if="wizardS2S.applying" style="display:inline-flex; align-items:center; gap:8px;">
        <svg class="animate-spin w-5 h-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"></path>
        </svg>
        Configuring…
      </span>
    </h3>
    <div v-else style="display:flex; align-items:center; gap:10px; margin-bottom:20px;">
      <div style="width:32px; height:32px; border-radius:50%; background:#10b981; display:flex; align-items:center; justify-content:center;">
        <svg xmlns="http://www.w3.org/2000/svg" class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="#fff" stroke-width="3"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>
      </div>
      <h3 class="text-base font-semibold" style="color:#10b981;">S2S Tunnel Configured</h3>
    </div>

    <!-- Fatal error -->
    <div v-if="wizardS2S.fatalError" style="padding:14px 16px; border-radius:8px; background:#fef2f2; border:1px solid #fca5a5; margin-bottom:16px;">
      <div class="text-sm font-semibold" style="color:#b91c1c;">Fatal error</div>
      <div class="text-sm" style="color:#7f1d1d; margin-top:4px;">{{ wizardS2S.fatalError }}</div>
    </div>

    <!-- Steps list -->
    <div style="display:flex; flex-direction:column; gap:8px; margin-bottom:24px;">
      <div v-for="(step, i) in wizardS2S.steps" :key="i"
           style="display:flex; align-items:flex-start; gap:12px; padding:14px 16px; border-radius:10px;"
           :style="{ background: theme==='dark' ? 'var(--surface-inset)' : 'var(--light-inset, #f9fafb)' }">
        <div style="width:28px; height:28px; border-radius:50%; display:flex; align-items:center; justify-content:center; flex-shrink:0; margin-top:1px;"
             :style="step.status === 'ok' ? 'background:#10b981;' : step.status === 'warn' ? 'background:#f59e0b;' : step.status === 'error' ? 'background:#ef4444;' : step.status === 'running' ? 'background:#3b82f6;' : 'background:var(--light-control-border, #d1d5db);'">
          <svg v-if="step.status === 'ok'" xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="#fff" stroke-width="3"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>
          <svg v-else-if="step.status === 'warn' || step.status === 'error'" xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="#fff" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/></svg>
          <svg v-else-if="step.status === 'running'" class="animate-spin w-4 h-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="#fff" stroke-width="4"></circle>
            <path class="opacity-75" fill="#fff" d="M4 12a8 8 0 018-8v8z"></path>
          </svg>
          <div v-else style="width:8px; height:8px; border-radius:50%; background:#9ca3af;"></div>
        </div>
        <div>
          <div class="text-sm font-medium dark:text-neutral-100">{{ step.label }}</div>
          <div v-if="step.detail" class="text-xs" style="margin-top:2px;"
               :style="step.status === 'warn' ? 'color:#f59e0b;' : step.status === 'error' ? 'color:#ef4444;' : 'color:#6b7280;'">
            {{ step.detail }}
          </div>
        </div>
      </div>
    </div>

    <div v-if="!wizardS2S.applying && wizardS2S.fatalError" class="flex gap-2 mb-4">
      <button type="button" class="ui-standard-action text-sm btn" @click="wizardS2S.step = 4; wizardS2SLoadEgress()">← Back to Options</button>
      <button v-if="wizardS2S.createdFwRuleId" type="button" class="btn" @click="activePage = 'firewall'">Open Firewall</button>
    </div>

    <!-- Created objects -->
    <div v-if="wizardS2S.done"
         style="padding:16px; border-radius:10px; border:1px solid #10b981; background:rgba(16,185,129,0.07); margin-bottom:20px;">
      <div class="text-sm font-semibold" style="color:#10b981; margin-bottom:12px;">Created objects</div>
      <div v-if="wizardS2S.createdLocalIfaceId" style="display:flex; align-items:center; justify-content:space-between; margin-bottom:8px;">
        <span class="text-sm dark:text-neutral-200">Local interface: {{ wizardS2S.localIfaceName }}</span>
        <button @click="activePage = 'interfaces'; activeInterfaceId = wizardS2S.createdLocalIfaceId"
                style="padding:5px 14px; border-radius:6px; border:none; cursor:pointer; font-size:0.8rem; font-weight:600; background:#10b981; color:#fff;" class="action-primary">Open</button>
      </div>
      <div v-if="wizardS2S.createdGatewayId" style="display:flex; align-items:center; justify-content:space-between; margin-bottom:8px;">
        <span class="text-sm dark:text-neutral-200">Gateway: {{ wizardS2S.gatewayName }}</span>
        <button @click="activePage = 'gateways'"
                style="padding:5px 14px; border-radius:6px; border:none; cursor:pointer; font-size:0.8rem; font-weight:600; background:#6366f1; color:#fff;" class="action-primary">Open</button>
      </div>
      <div v-if="wizardS2S.createdFwRuleId" style="display:flex; align-items:center; justify-content:space-between; margin-bottom:8px;">
        <span class="text-sm dark:text-neutral-200">PBR rule: {{ wizardS2S.fwRuleName }}</span>
        <button @click="activePage = 'firewall'"
                style="padding:5px 14px; border-radius:6px; border:none; cursor:pointer; font-size:0.8rem; font-weight:600; background:#6366f1; color:#fff;" class="action-primary">Open</button>
      </div>
    </div>

    <div v-if="wizardS2S.done" style="display:flex; gap:10px; flex-wrap:wrap;">
      <button @click="wizardS2SInit()"
              style="padding:9px 20px; border-radius:8px; cursor:pointer; font-size:0.85rem; font-weight:600; background:transparent;"
              :style="{ border: '1px solid ' + (theme==='dark' ? '#525252' : 'var(--light-control-border, #d1d5db)'), color: theme==='dark' ? '#9ca3af' : '#6b7280' }">← Run again</button>
      <button @click="activePage = 'interfaces'"
              style="padding:9px 20px; border-radius:8px; border:none; cursor:pointer; font-size:0.85rem; font-weight:600; background:#3b82f6; color:#fff;" class="action-primary">Go to Interfaces</button>
    </div>
  </div><!-- /step 5 -->

</div><!-- /activePage === 'wizard-cascade-s2s' -->
</template>
