<script setup>
import { computed, onBeforeUnmount, onMounted, useTemplateRef } from 'vue';

const title = defineModel('title', { type: String, required: true });
const props = defineProps({
  graphs: { type: Array, required: true },
  colors: { type: Object, required: true },
  snapshot: Object,
  graphLabel: { type: Function, required: true },
});
const emit = defineEmits(['toggle', 'set-color', 'close', 'save']);
const dialog = useTemplateRef('dialog');
const sections = computed(() => [
  { title: 'System', color: true, keys: ['cpu', 'mem'] },
  { title: 'Network Interfaces', color: true, keys: (props.snapshot?.interfaces || []).flatMap(iface => [`net:${iface}:rx`, `net:${iface}:tx`]) },
  { title: 'Gateways', color: false, keys: Object.keys(props.snapshot?.gateways || {}).map(id => 'gateway:' + id) },
]);

onMounted(() => dialog.value.showModal());
onBeforeUnmount(() => dialog.value.close());
</script>

<template>
  <dialog ref="dialog" class="monitoring-config bg-white dark:bg-neutral-700"
    aria-labelledby="configure-graphs-title" @cancel.prevent="emit('close')" @click.self="emit('close')">
    <form @submit.prevent="emit('save')">
      <header class="monitoring-config-header">
        <h3 id="configure-graphs-title" class="text-base font-semibold dark:text-neutral-100">Configure Graphs</h3>
        <button type="button" aria-label="Close" class="text-lg text-gray-500 dark:text-neutral-300" @click="emit('close')">✕</button>
      </header>
      <div class="monitoring-config-content">
        <label class="monitoring-config-label" for="monitoring-widget-title">Widget Title</label>
        <input id="monitoring-widget-title" v-model="title" type="text" maxlength="40" autofocus
          placeholder="e.g. Server Load" class="monitoring-config-title text-sm dark:text-neutral-100 dark:bg-neutral-600 rounded">
        <p class="mb-3 text-xs text-gray-500 dark:text-neutral-400">Select metrics to display in this widget. Each appears as a separate chart.</p>
        <template v-for="section in sections" :key="section.title">
          <fieldset v-if="section.keys.length" class="monitoring-config-section">
            <legend class="monitoring-config-label">{{ section.title }}</legend>
            <p v-if="!section.color" class="mb-1 text-xs text-gray-500 dark:text-neutral-400">
              🟢 Healthy · 🟡 Degraded · 🔴 Down · ⚫ Admin Down
            </p>
            <div v-for="key in section.keys" :key="key" class="monitoring-config-row">
              <label class="text-sm dark:text-neutral-200">
                <input type="checkbox" :checked="graphs.includes(key)" @change="emit('toggle', key)">
                {{ graphLabel(key) }}
              </label>
              <input v-if="section.color" type="color" :value="colors[key] || '#22d3ee'"
                :aria-label="graphLabel(key) + ' color'" @input="emit('set-color', key, $event.target.value)">
            </div>
          </fieldset>
          <p v-else-if="section.title === 'Network Interfaces'" class="mb-3 text-xs text-gray-500 dark:text-neutral-400">
            No metrics data yet — wait a few seconds
          </p>
        </template>
      </div>
      <footer class="monitoring-config-actions">
        <button type="button" class="text-sm text-gray-500 dark:text-neutral-400 modal-action modal-action-cancel"
          @click="emit('close')">Cancel</button>
        <button type="submit" class="text-sm text-white rounded modal-action modal-action-save">Save</button>
      </footer>
    </form>
  </dialog>
</template>

<style scoped>
.monitoring-config {
  inset: min(40px, 6vh) 0 auto;
  width: min(420px, calc(100% - 32px));
  max-height: calc(100% - min(80px, 12vh));
  margin: 0 auto;
  padding: 0;
  border: 0;
  border-radius: 8px;
  overflow: hidden;
}
.monitoring-config form {
  display: flex;
  flex-direction: column;
  max-height: inherit;
}
.monitoring-config-content {
  overflow-y: auto;
  overscroll-behavior: contain;
}
.monitoring-config::backdrop { background: rgb(0 0 0 / 50%); }
.monitoring-config-header,
.monitoring-config-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}
.monitoring-config-header {
  justify-content: space-between;
  padding: 20px 24px 16px;
  border-bottom: 1px solid var(--light-divider, #e5e7eb);
}
.monitoring-config-content { padding: 16px 24px 0; }
.monitoring-config-title {
  display: block;
  width: 100%;
  margin: 6px 0 12px;
  padding: 7px 10px;
  border: 1px solid var(--light-control-border, #d1d5db);
}
.dark .monitoring-config-header,
.dark .monitoring-config-title { border-color: #525252; }
.monitoring-config-label {
  padding: 0;
  color: #6b7280;
  font-size: 0.75rem;
  font-weight: 600;
}
.dark .monitoring-config-label { color: #a3a3a3; }
.monitoring-config-section { min-width: 0; margin-bottom: 12px; padding: 0; border: 0; }
.monitoring-config-row,
.monitoring-config-row label {
  display: flex;
  align-items: center;
  gap: 10px;
}
.monitoring-config-row label { flex: 1; min-height: 32px; cursor: pointer; }
.monitoring-config-row input[type="checkbox"] { width: 15px; height: 15px; }
.monitoring-config-row input[type="color"] {
  width: 28px;
  height: 24px;
  padding: 1px;
  border: 1px solid var(--light-control-border, #d1d5db);
  border-radius: 4px;
  background: transparent;
  cursor: pointer;
}
.monitoring-config-actions { justify-content: flex-end; padding: 12px 24px 20px; }
.monitoring-config-actions button { padding: 8px 16px; }
.monitoring-config-actions button[type="submit"] { background: #2563eb; }
</style>
