<script setup>
import { markRaw, onBeforeUnmount, useTemplateRef, watch } from 'vue';
import { GridStack } from 'gridstack';
import 'gridstack/dist/gridstack.min.css';
import 'gridstack/dist/gridstack-extra.min.css';
import WidgetCard from './dashboard/WidgetCard.vue';

defineOptions({ compatConfig: { MODE: 3 } });
const props = defineProps({
  widgets: { type: Array, required: true },
  state: String,
  revision: Number,
  label: Function,
});
const emit = defineEmits(['mount-grid', 'destroy-grid', 'scale', 'remove', 'retry']);
const grid = useTemplateRef('grid');

// GridStack retains DOM references and compares instances by identity.
function createGrid(options, element) {
  return markRaw(GridStack.init(options, element));
}

watch([grid, () => props.revision], ([element]) => {
  if (element) emit('mount-grid', element, createGrid);
}, { flush: 'post' });
onBeforeUnmount(() => emit('destroy-grid'));
</script>

<template>
  <div class="dashboard-page">
    <div class="dashboard-scroll">
      <div v-if="state === 'loading'" role="status" class="p-3 text-sm text-gray-500 dark:text-neutral-400">Loading…</div>
      <div v-else-if="state === 'ready'" class="dashboard-grid-surface">
        <div class="grid-stack" id="dashboard-grid" ref="grid">
          <div v-for="w in widgets" :key="w.id" class="grid-stack-item"
            :gs-id="w.id" :gs-x="w.x" :gs-y="w.y" :gs-w="w.w" :gs-h="w.h"
            gs-min-w="2" gs-min-h="2">
            <WidgetCard :widget="w" :label="label(w.type)"
              @scale="emit('scale', w.id, $event)" @remove="emit('remove', w.id)">
              <template #actions><slot name="actions" :w="w" /></template>
              <slot :w="w" />
            </WidgetCard>
          </div>
        </div>
      </div>
      <div v-else role="alert" class="p-3 text-sm">
        Unable to load dashboard.
        <button type="button" class="underline" @click="emit('retry')">Retry</button>
      </div>
    </div>
  </div>
</template>
