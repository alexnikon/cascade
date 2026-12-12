<script setup>
defineOptions({ compatConfig: { MODE: 3 } });
defineProps({ mobileNavOpen: Boolean });
defineEmits(['close-navigation', 'keydown']);
</script>

<template>
  <div class="flex app-shell" :class="{ 'mobile-nav-open': mobileNavOpen }" @keydown="$emit('keydown', $event)">
    <div class="app-layout">
      <slot name="sidebar" />
      <div class="app-screen">
        <slot />
        <div v-if="mobileNavOpen" class="mobile-nav-backdrop" aria-hidden="true" @click="$emit('close-navigation')"></div>
      </div>
    </div>
  </div>
</template>
