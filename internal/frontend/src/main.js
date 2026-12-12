import { configureCompat, createApp, defineAsyncComponent } from 'vue';
import { GridStack } from 'gridstack';
import 'gridstack/dist/gridstack.min.css';
import 'gridstack/dist/gridstack-extra.min.css';
import AppShell from './AppShell.vue';
import AppSidebar from './components/AppSidebar.vue';
import SectionToolbar from './components/SectionToolbar.vue';
import { appOptions } from '../www/js/app.js';

// The remaining page markup still uses Vue 2 template and instance APIs.
// Keep compatibility scoped to this transitional entry point.
configureCompat({ MODE: 2 });
window.GridStack = GridStack;
const app = createApp(appOptions);
app.component('app-shell', AppShell);
app.component('app-sidebar', AppSidebar);
app.component('section-toolbar', SectionToolbar);
app.component('diagnostics-page', defineAsyncComponent(() => import('./pages/DiagnosticsPage.vue')));
app.component('nat-page', defineAsyncComponent(() => import('./pages/NatPage.vue')));
app.component('firewall-page', defineAsyncComponent(() => import('./pages/FirewallPage.vue')));
app.component('firewall-aliases-page', defineAsyncComponent(() => import('./pages/FirewallAliasesPage.vue')));
app.component('routing-page', defineAsyncComponent(() => import('./pages/RoutingPage.vue')));
app.component('gateways-page', defineAsyncComponent(() => import('./pages/GatewaysPage.vue')));
app.mount('#app');
