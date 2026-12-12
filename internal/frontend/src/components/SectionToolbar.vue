<script setup>
import { ref } from 'vue';

defineOptions({ compatConfig: { MODE: 3 } });
defineProps({
  serverLabel: String,
  title: String,
  mobileNavOpen: Boolean,
  showActions: Boolean,
});
defineEmits(['toggle-navigation']);

const menuButton = ref(null);
defineExpose({ menuButton });
</script>

<template>
  <header class="section-toolbar">
    <div class="section-toolbar-row">
      <button ref="menuButton" type="button" class="mobile-menu-button"
        :aria-label="mobileNavOpen ? 'Close navigation' : 'Open navigation'" aria-controls="app-navigation"
        :aria-expanded="String(mobileNavOpen)" @click="$emit('toggle-navigation')">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h16"/>
        </svg>
      </button>
      <div class="section-toolbar-heading">
        <div class="section-server-label text-xs text-gray-500 dark:text-neutral-400 truncate">{{ serverLabel }}</div>
        <h1 class="section-title dark:text-neutral-200">{{ title }}</h1>
      </div>
      <div v-if="showActions" class="section-toolbar-controls" :inert="mobileNavOpen">
        <slot name="actions" />
      </div>
    </div>
    <slot name="tabs" />
  </header>
</template>
