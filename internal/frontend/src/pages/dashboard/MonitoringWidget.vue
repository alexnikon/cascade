<script setup>
import { defineAsyncComponent } from 'vue';
import { retryPageLoad } from '../../page-loading.mjs';
import PageLoadError from '../../components/PageLoadError.vue';

defineOptions({ compatConfig: { MODE: 3 } });
defineProps({
  widget: { type: Object, required: true },
  historyDisabled: Boolean,
  height: Number,
  graphLabel: Function,
  chartOptions: Function,
  chartSeries: Function,
});
const MonitoringChart = defineAsyncComponent({
  loader: () => import('./MonitoringChart.vue'),
  errorComponent: PageLoadError,
  onError: retryPageLoad,
});
</script>

<template>
  <div v-if="!widget.graphs?.length" class="flex items-center justify-center" style="min-height:60px;">
    <span class="text-xs text-gray-400 dark:text-neutral-500">Click ⚙ to add graphs</span>
  </div>
  <div v-for="key in widget.graphs" :key="key" class="monitoring-chart">
    <span class="monitoring-chart-label text-gray-500 dark:text-neutral-400">{{ graphLabel(key) }}</span>
    <p v-if="historyDisabled" :style="{ height: height + 'px' }"
      class="flex items-center justify-center text-xs text-gray-500 dark:text-neutral-400">
      Metrics history is disabled
    </p>
    <MonitoringChart v-else :height="height" :options="chartOptions(widget.id, key)"
      :series="chartSeries(widget.id, key)" />
  </div>
</template>
