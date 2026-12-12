import { configureCompat, createApp, defineAsyncComponent } from 'vue';
import { retryPageLoad } from './page-loading.mjs';
import AppShell from './AppShell.vue';
import AppSidebar from './components/AppSidebar.vue';
import AuthScreen from './components/auth/AuthScreen.vue';
import FirstRunSetup from './components/auth/FirstRunSetup.vue';
import PageLoadError from './components/PageLoadError.vue';
import SectionToolbar from './components/SectionToolbar.vue';
import { appOptions } from '../www/js/app.js';

// The remaining page markup still uses Vue 2 template and instance APIs.
// Keep compatibility scoped to this transitional entry point.
configureCompat({ MODE: 2 });
appOptions.componentAuth = true;
appOptions.componentDashboard = true;
const app = createApp(appOptions);
app.component('app-shell', AppShell);
app.component('app-sidebar', AppSidebar);
app.component('auth-screen', AuthScreen);
app.component('first-run-setup', FirstRunSetup);
app.component('section-toolbar', SectionToolbar);
function loadPage(loader) {
  return defineAsyncComponent({ loader, errorComponent: PageLoadError, onError: retryPageLoad });
}

app.component('dashboard-page', loadPage(() => import('./pages/DashboardPage.vue')));
app.component('diagnostics-page', loadPage(() => import('./pages/DiagnosticsPage.vue')));
app.component('nat-page', loadPage(() => import('./pages/NatPage.vue')));
app.component('firewall-page', loadPage(() => import('./pages/FirewallPage.vue')));
app.component('firewall-aliases-page', loadPage(() => import('./pages/FirewallAliasesPage.vue')));
app.component('routing-page', loadPage(() => import('./pages/RoutingPage.vue')));
app.component('gateways-page', loadPage(() => import('./pages/GatewaysPage.vue')));
app.component('remotes-page', loadPage(() => import('./pages/RemotesPage.vue')));
app.component('speed-test-dialog', loadPage(() => import('./pages/remotes/SpeedTestDialog.vue')));
app.component('remote-add-dialog', loadPage(() => import('./pages/remotes/RemoteAddDialog.vue')));
app.component('remote-edit-dialog', loadPage(() => import('./pages/remotes/RemoteEditDialog.vue')));
app.component('interfaces-page', loadPage(() => import('./pages/InterfacesPage.vue')));
app.component('interface-create-dialog', loadPage(() => import('./pages/interfaces/InterfaceCreateDialog.vue')));
app.component('interface-export-dialog', loadPage(() => import('./pages/interfaces/InterfaceExportDialog.vue')));
app.component('interface-import-dialog', loadPage(() => import('./pages/interfaces/InterfaceImportDialog.vue')));
app.component('interface-edit-dialog', loadPage(() => import('./pages/interfaces/InterfaceEditDialog.vue')));
app.component('amnezia-template-dialog', loadPage(() => import('./pages/settings/AmneziaTemplateDialog.vue')));
app.component('amnezia-generator-dialog', loadPage(() => import('./pages/settings/AmneziaGeneratorDialog.vue')));
app.component('quick-peer-dialog', loadPage(() => import('./pages/interfaces/QuickPeerDialog.vue')));
app.component('peer-delete-dialog', loadPage(() => import('./pages/interfaces/PeerDeleteDialog.vue')));
app.component('interface-delete-dialog', loadPage(() => import('./pages/interfaces/InterfaceDeleteDialog.vue')));
app.component('peer-edit-dialog', loadPage(() => import('./pages/interfaces/PeerEditDialog.vue')));
app.component('settings-page', loadPage(() => import('./pages/SettingsPage.vue')));
app.component('totp-setup-dialog', loadPage(() => import('./pages/settings/TotpSetupDialog.vue')));
app.component('restore-password-dialog', loadPage(() => import('./pages/settings/RestorePasswordDialog.vue')));
app.component('restore-preview-dialog', loadPage(() => import('./pages/settings/RestorePreviewDialog.vue')));
app.component('totp-disable-dialog', loadPage(() => import('./pages/settings/TotpDisableDialog.vue')));
app.component('add-user-dialog', loadPage(() => import('./pages/settings/AddUserDialog.vue')));
app.component('create-token-dialog', loadPage(() => import('./pages/settings/CreateTokenDialog.vue')));
app.component('new-token-dialog', loadPage(() => import('./pages/settings/NewTokenDialog.vue')));
app.component('alias-tooltip', loadPage(() => import('./pages/firewall/AliasTooltip.vue')));
app.component('uplink-wizard-page', loadPage(() => import('./pages/UplinkWizardPage.vue')));
app.component('cascade-s2-s-wizard-page', loadPage(() => import('./pages/CascadeS2SWizardPage.vue')));
app.mount('#app');
