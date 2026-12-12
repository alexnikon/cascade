<script setup>
import { ref } from 'vue';

defineProps({
  logoDark: String,
  logoLight: String,
  theme: String,
  uiTheme: String,
  themeLabel: String,
  isCompactViewport: Boolean,
  mobileNavOpen: Boolean,
  remotes: { type: Array, required: true },
  activeRemoteId: String,
  activeServerLabel: String,
  localServerName: String,
  pageTitle: String,
  settingsServerKey: String,
  globalSettings: { type: Object, required: true },
  sidebarMenu: { type: Array, required: true },
  activePage: String,
  requiresPassword: Boolean,
  versionInfo: Object,
  updateChecking: Boolean,
  updateBannerDismissed: Boolean,
});
defineEmits([
  'select-server', 'copy-public-ip', 'select-page', 'toggle-theme',
  'logout', 'check-for-updates', 'dismiss-update',
]);

const element = ref(null);
const hoverPage = ref(null);
defineExpose({ element });
</script>

<template>
<nav id="app-navigation" ref="element" class="flex-shrink-0 flex flex-col app-nav"
  :aria-hidden="isCompactViewport ? String(!mobileNavOpen) : 'false'"
  :inert="isCompactViewport && !mobileNavOpen">
  <!-- Logo -->
  <div style="padding: 20px 16px 14px;">
    <img v-if="theme === 'dark'" :src="logoDark" style="width:216px; height:auto; display:block;" alt="Cascade" />
    <img v-else :src="logoLight" style="width:216px; height:auto; display:block;" alt="Cascade" />
  </div>
  <div class="app-nav-divider nav-server">
    <template v-if="remotes.length">
      <select class="nav-server-select" aria-label="Server" :title="activeServerLabel"
        :value="activeRemoteId || '__local__'"
        @change="$emit('select-server', $event.target.value)">
        <option value="__local__">🏠 {{ localServerName || (!activeRemoteId ? pageTitle : 'Local') }}</option>
        <option v-for="r in remotes" :key="r.id" :value="r.id">🌎 {{ r.name }}</option>
      </select>
    </template>
    <div v-else class="nav-server-name truncate" :title="activeServerLabel">{{ activeServerLabel }}</div>

    <div class="nav-server-meta">
      <template v-if="settingsServerKey === (activeRemoteId || '__local__')">
        <span class="nav-server-address">
          <button type="button" @click="$emit('copy-public-ip')"
            :disabled="!globalSettings.resolvedPublicIP"
            class="nav-server-ip font-mono truncate"
            title="Copy public IP">
            {{ globalSettings.resolvedPublicIP || '…' }}
          </button>
          <span v-if="globalSettings.publicIPWarning" class="nav-server-warning"
            role="img" :aria-label="globalSettings.publicIPWarning" :title="globalSettings.publicIPWarning"></span>
        </span>
        <template v-if="globalSettings.awgMode">
          <span v-if="globalSettings.awgMode === 'userspace'" class="ui-badge bg-blue-100"
            title="Running amneziawg-go (userspace)">USERSPACE</span>
          <span v-else class="ui-badge bg-green-100" title="Running AmneziaWG kernel module">KERNEL</span>
          <span v-if="globalSettings.networkMode === 'bridge'" class="ui-badge bg-yellow-100"
            title="Docker bridge network mode">BRIDGE</span>
          <span v-else-if="globalSettings.networkMode === 'none'" class="ui-badge bg-red-100"
            title="Docker none network mode">NONE</span>
          <span v-else class="ui-badge bg-gray-100" title="Docker host network mode">HOST</span>
        </template>
      </template>
      <span v-if="activeRemoteId" class="ui-badge bg-yellow-100" title="Managing remote server">REMOTE</span>
    </div>
  </div>

  <!-- Menu items -->
  <div style="padding: 8px 8px 0;" class="app-nav-menu">
    <template v-for="page in sidebarMenu" :key="page.id">
      <!-- Section header -->
      <div v-if="page.type === 'header'">
        <div class="text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-neutral-500"
          style="padding: 12px 12px 4px; margin-top: 4px;">
          {{ page.label }}
        </div>
      </div>
      <!-- Regular menu item -->
      <button v-else
        @click="$emit('select-page', page.id)"
        :aria-current="activePage === page.id ? 'page' : undefined"
        @mouseenter="hoverPage = page.id"
        @mouseleave="hoverPage = null"
        :class="activePage === page.id ? 'bg-gray-200 dark:bg-neutral-600 text-gray-900 dark:text-white font-semibold' : 'text-gray-600 dark:text-neutral-400'"
        :style="hoverPage === page.id && activePage !== page.id ? 'background-color: rgba(0,0,0,0.05);' : ''"
        class="w-full text-left text-sm cursor-pointer rounded transition"
        style="padding: 10px 12px; margin-bottom: 2px; display: block;">
        {{ page.label }}
      </button>
    </template>
  </div>
  <!-- Bottom controls -->
  <div class="app-nav-footer">
    <div class="flex gap-2" style="align-items: center;">
      <!-- Theme toggle -->
      <button type="button" @click="$emit('toggle-theme')"
        class="flex items-center justify-center h-8 px-2 gap-1.5 rounded-full bg-gray-200 dark:bg-neutral-700 transition"
        :title="themeLabel"
        :aria-label="themeLabel">
        <svg v-if="uiTheme === 'light'" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="w-4 h-4">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 3v2.25m6.364.386-1.591 1.591M21 12h-2.25m-.386 6.364-1.591-1.591M12 18.75V21m-4.773-4.227-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0Z" />
        </svg>
        <svg v-else-if="uiTheme === 'dark'" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="w-4 h-4 text-neutral-400">
          <path stroke-linecap="round" stroke-linejoin="round" d="M21.752 15.002A9.72 9.72 0 0 1 18 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 0 0 3 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 0 0 9.002-5.998Z" />
        </svg>
        <svg v-else xmlns="http://www.w3.org/2000/svg" fill="currentColor" viewBox="0 0 24 24" class="w-4 h-4 fill-gray-600 dark:fill-neutral-400">
          <path d="M12,2.2c-5.4,0-9.8,4.4-9.8,9.8s4.4,9.8,9.8,9.8s9.8-4.4,9.8-9.8S17.4,2.2,12,2.2z M3.8,12c0-4.5,3.7-8.2,8.2-8.2v16.5C7.5,20.2,3.8,16.5,3.8,12z" />
        </svg>
        <span class="font-semibold uppercase text-gray-600 dark:text-neutral-300"
          style="font-size:10px; letter-spacing:0.04em; line-height:1;">{{ uiTheme }}</span>
      </button>
      <div class="flex-grow"></div>
      <!-- Logout -->
      <span v-if="requiresPassword"
        class="text-xs text-gray-400 dark:text-neutral-400 cursor-pointer"
        @click="$emit('logout')">
        Logout
      </span>
    </div>
    <!-- Version row -->
    <div style="margin-top: 8px; display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
      <span v-if="versionInfo"
        class="text-xs font-mono"
        :style="{ color: theme === 'dark' ? '#a3a3a3' : '#9ca3af' }"
        :title="versionInfo.gitCommit ? 'commit ' + versionInfo.gitCommit : ''">
        {{ versionInfo.version }}
      </span>
      <!-- API Guide link -->
      <a href="./docs/api-viewer.html"
        target="_blank"
        :style="{ color: theme === 'dark' ? '#a3a3a3' : '#6b7280' }"
        style="display:inline-flex; align-items:center; gap:3px; font-size:11px; text-decoration:none;"
        title="API Guide">
        <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/>
        </svg>
        API Guide
      </a>
      <!-- Check for updates button (shown only when no update available) -->
      <button v-if="versionInfo && !versionInfo.updateAvailable"
        @click="$emit('check-for-updates')"
        :disabled="updateChecking"
        :title="updateChecking ? 'Checking...' : 'Check for updates'"
        style="display:inline-flex; align-items:center; gap:3px; padding:1px 7px; border-radius:999px; font-size:11px; font-weight:500; border:none; cursor:pointer; flex-shrink:0;"
        :style="{ background: theme==='dark' ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.06)', color: theme==='dark' ? '#a3a3a3' : '#6b7280', opacity: updateChecking ? 0.6 : 1 }">
        <span v-if="updateChecking">...</span>
        <span v-else>↻</span>
      </button>

      <!-- Update available badge -->
      <span v-if="versionInfo && versionInfo.updateAvailable && !updateBannerDismissed"
        style="display:inline-flex; align-items:center; gap:3px; flex-shrink:0;">
        <a v-if="versionInfo.releaseURL" :href="versionInfo.releaseURL"
          target="_blank"
          :title="'New version available: ' + versionInfo.latestVersion + '\nUpdate the image tag in docker-compose.yml, then run docker compose pull and docker compose up -d'"
          style="display:inline-flex; align-items:center; gap:3px; padding:1px 7px; border-radius:999px; font-size:11px; font-weight:600; text-decoration:none; background:#f59e0b; color:#fff;">
          ↑ {{ versionInfo.latestVersion }}
        </a>
        <span v-else :title="versionInfo.changelog || ('New version available: ' + versionInfo.latestVersion)">
          ↑ {{ versionInfo.latestVersion }}
        </span>
        <button @click="$emit('dismiss-update')" title="Dismiss"
          style="display:inline-flex; align-items:center; justify-content:center; width:14px; height:14px; border-radius:50%; border:none; background:rgba(0,0,0,0.15); color:#9ca3af; font-size:10px; cursor:pointer; padding:0; line-height:1;">×</button>
      </span>
    </div>
  </div>
</nav>
</template>
