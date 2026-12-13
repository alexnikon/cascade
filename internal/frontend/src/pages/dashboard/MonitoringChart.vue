<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';

const props = defineProps({
  options: { type: Object, required: true },
  series: { type: Array, required: true },
  latestValue: Number,
  sampleTime: Number,
});

const host = ref(null);
const height = ref(0);
const legendHeight = ref(0);
const minLegendHeight = computed(() => props.options.gateway ? 56 : 22);
const showLegend = computed(() => height.value >= minLegendHeight.value + (props.options.gateway ? 32 : 45));
const plotHeight = computed(() => Math.max(1, height.value -
  (showLegend.value ? Math.max(minLegendHeight.value, legendHeight.value) : 0)));
const showTimeAxis = computed(() => props.options.showTimeAxis && plotHeight.value >= 45);
const formatSampleTime = uPlot.fmtDate('{HH}:{mm}:{ss}');
const formatHistoryTime = uPlot.fmtDate('{YYYY}-{MM}-{DD} {HH}:{mm}:{ss}');
const data = computed(() => {
  const columns = props.options.colors.map((_, index) => props.series[index]?.data ?? []);
  // Dashboard series for the same metric share the same sample times.
  return [columns[0].map(({ x }) => x / 1000), ...columns.map(points => points.map(({ y }) => y ?? null))];
});

let chart;
let legend;
let observer;

function render() {
  if (legend) observer.unobserve(legend);
  legend = undefined;
  chart?.destroy();
  chart = undefined;
  const width = host.value?.clientWidth;
  if (!width || !height.value) return;

  const { gateway, colors, axisColor, gridColor, formatValue, valueLabel } = props.options;
  const axis = { stroke: axisColor, font: '9px system-ui', ticks: { show: false } };
  const paths = gateway ? uPlot.paths.stepped({ align: 1 }) : uPlot.paths.spline();

  chart = new uPlot({
    width,
    height: plotHeight.value,
    padding: plotHeight.value >= 24 ? [6, 8, 8, 0] : [0, 8, 0, 0],
    legend: {
      show: showLegend.value,
      markers: { width: 0, fill: (_plot, index) => colors[index - 1] },
    },
    cursor: { drag: { x: false, y: false, setScale: false } },
    scales: { y: { range: gateway ? [0, 100] : (_chart, _min, max) => [0, max > 0 ? max * 1.1 : 1] } },
    axes: [
      { ...axis, show: showTimeAxis.value, size: 18, grid: { show: false } },
      { ...axis, size: 48, grid: { stroke: gridColor, width: 1 },
        values: (_chart, values) => values.map(value => formatValue?.(value) ?? value) },
    ],
    series: [
      {
        value: (_plot, timestamp) => {
          if (timestamp != null) return formatHistoryTime(new Date(timestamp * 1000));
          return props.latestValue == null || props.sampleTime == null
            ? '—' : formatSampleTime(new Date(props.sampleTime));
        },
      },
      ...colors.map((color, index) => ({
        label: gateway ? props.series[index].name : valueLabel,
        paths,
        width: 2,
        stroke: color,
        fill: gateway ? undefined : `color-mix(in srgb, ${color} 18%, transparent)`,
        points: { show: false },
        value: (plot, value) => {
          if (plot.cursor.idx == null && props.latestValue != null) {
            // The live Gateway snapshot contains one status, while history contains percentages.
            value = gateway ? (props.latestValue === index ? 100 : 0) : props.latestValue;
          }
          return value == null ? '—' : formatValue?.(value) ?? Number(value.toFixed(2));
        },
      })),
    ],
  }, data.value, host.value);
  legend = chart.root.querySelector('.u-legend');
  if (legend) observer.observe(legend);
}

function syncSize() {
  const width = host.value?.clientWidth;
  height.value = host.value?.clientHeight ?? 0;
  legendHeight.value = legend?.offsetHeight ?? 0;
  if (!width || !height.value) return;
  if (!chart) render();
  else if (chart.width !== width || chart.height !== plotHeight.value) {
    chart.setSize({ width, height: plotHeight.value });
  }
}

onMounted(() => {
  observer = new ResizeObserver(syncSize);
  observer.observe(host.value);
  syncSize();
});

watch([() => props.options, showLegend, showTimeAxis], render, { flush: 'post' });
watch(data, points => chart?.setData(points), { flush: 'post' });
watch([() => props.latestValue, () => props.sampleTime], () => {
  if (chart && chart.cursor.idx == null) chart.setLegend({});
}, { flush: 'post' });

onBeforeUnmount(() => {
  observer?.disconnect();
  chart?.destroy();
});
</script>

<template>
  <div ref="host" class="monitoring-plot" :class="{ 'monitoring-plot-gateway': options.gateway }"></div>
</template>

<style scoped>
.monitoring-plot { min-width: 0; min-height: 0; color: var(--control-text); }
.monitoring-plot :deep(.uplot) { width: 100%; }
.monitoring-plot :deep(.u-legend) {
  border-spacing: 0;
  font-size: 10px;
  line-height: 20px;
  width: 100%;
  white-space: nowrap;
}
.monitoring-plot :deep(.u-legend tbody) {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  column-gap: 8px;
}
.monitoring-plot :deep(.u-series) { margin: 0; }
.monitoring-plot :deep(.u-series > *) { padding: 0 3px; vertical-align: top; }
.monitoring-plot :deep(.u-legend .u-marker) {
  width: 1.2em;
  height: 2px;
  border-radius: 1px;
}
.monitoring-plot :deep(.u-series:first-child .u-marker) { display: none; }
.monitoring-plot-gateway :deep(.u-legend) { line-height: 18px; }
.monitoring-plot-gateway :deep(.u-legend tbody) {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-auto-rows: 18px;
}
.monitoring-plot-gateway :deep(.u-series:first-child) { grid-column: 1 / -1; }
</style>
