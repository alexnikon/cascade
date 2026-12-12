<script setup>
import { onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';
import ApexCharts from '../../../www/js/vendor/apexcharts.min.js';

defineOptions({ compatConfig: { MODE: 3 } });
const props = defineProps({
  options: { type: Object, required: true },
  series: { type: Array, required: true },
  height: { type: Number, required: true },
});
const host = useTemplateRef('host');
const failed = ref(false);
let chart;
let updating = false;
let appliedOptions;
let appliedSeries;
let appliedHeight;

// ApexCharts mutates its inputs. Keep the shared cache and formatter functions intact.
function copy(value) {
  if (Array.isArray(value)) return value.map(copy);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, copy(entry)]));
  }
  return value;
}

function dispose() {
  const instance = chart;
  chart = null;
  instance?.destroy();
}

async function sync() {
  if (updating || failed.value) return;
  updating = true;
  try {
    // A completed operation picks up the latest props even if they changed mid-update.
    while (host.value && (props.options !== appliedOptions || props.series !== appliedSeries || props.height !== appliedHeight)) {
      const { options, series, height } = props;
      const optionsChanged = options !== appliedOptions;
      const seriesChanged = series !== appliedSeries;
      const heightChanged = height !== appliedHeight;
      appliedOptions = options;
      appliedSeries = series;
      appliedHeight = height;

      if (!chart) {
        const config = copy(options);
        config.chart.height = height;
        config.series = copy(series);
        chart = new ApexCharts(host.value, config);
        await chart.render();
      } else if (optionsChanged || heightChanged) {
        const config = optionsChanged ? copy(options) : { chart: {} };
        config.chart.height = height;
        if (seriesChanged) config.series = copy(series);
        await chart.updateOptions(config, false, false, false);
      } else {
        await chart.updateSeries(copy(series), false);
      }
      if (!chart) return;
    }
  } catch (error) {
    if (host.value) {
      console.error('Monitoring chart failed to render', error);
      failed.value = true;
      dispose();
    }
  } finally {
    updating = false;
  }
}

onMounted(sync);
watch(() => [props.options, props.series, props.height], sync, { flush: 'post' });
onBeforeUnmount(dispose);
</script>

<template>
  <div ref="host"></div>
  <p v-if="failed" role="status" class="p-2 text-xs text-gray-500 dark:text-neutral-400">Unable to display this chart.</p>
</template>
