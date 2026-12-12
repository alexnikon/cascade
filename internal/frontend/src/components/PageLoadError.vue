<script setup>
defineOptions({ compatConfig: { MODE: 3 } });

// Forms and pending operations can belong to the shell or another page.
function reloadCascade() {
  if (window.confirm('Reload Cascade? Unsaved changes will be lost.')) {
    window.location.reload();
  }
}
</script>

<template>
  <div class="flex flex-col items-start gap-2" role="alert">
    <p>This section could not load. Check your connection or reload Cascade if it was updated.</p>
    <button type="button" class="px-4 py-2 border border-gray-300 dark:border-neutral-500 rounded text-sm" @click="reloadCascade">Reload Cascade</button>
  </div>
</template>
