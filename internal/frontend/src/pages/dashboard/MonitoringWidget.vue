<script setup>
import { defineAsyncComponent } from 'vue';
import { retryPageLoad } from '../../page-loading.mjs';
import PageLoadError from '../../components/PageLoadError.vue';

defineProps({
  widget: { type: Object, required: true },
  historyDisabled: Boolean,
  height: Number,
  graphLabel: Function,
  chartOptions: Function,
  chartSeries: Function,
  chartLatestValue: Function,
  sampleTime: Number,
});
const MonitoringChart = defineAsyncComponent({
  loader: () => import('./MonitoringChart.vue'),
  errorComponent: PageLoadError,
  onError: retryPageLoad,
});
</script>

<template>
  <div v-if="!widget.graphs?.length" class="flex items-center justify-center" style="min-height:60px;">
    <span class="text-xs text-gray-400 dark:text-neutral-500">Select Edit to add graphs</span>
  </div>
  <div v-for="key in widget.graphs" :key="key" class="monitoring-chart" :style="{ height: height + 'px' }">
    <span class="monitoring-chart-label text-gray-500 dark:text-neutral-400">{{ graphLabel(key) }}</span>
    <p v-if="historyDisabled"
      class="flex items-center justify-center text-xs text-gray-500 dark:text-neutral-400">
      Metrics history is disabled
    </p>
    <MonitoringChart v-else :options="chartOptions(widget.id, key)" :series="chartSeries(widget.id, key)"
      :latest-value="chartLatestValue(key)" :sample-time="sampleTime" />
  </div>
</template>
