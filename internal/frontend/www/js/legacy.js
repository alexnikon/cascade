import { appOptions } from './app.js';

new Vue({ ...appOptions, components: { apexchart: VueApexCharts }, el: '#app' });
