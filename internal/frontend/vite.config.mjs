import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  base: '/build/',
  publicDir: false,
  plugins: [vue()],
  // The Go-rendered root template is compiled in the browser.
  resolve: {
    alias: [{ find: /^vue$/, replacement: 'vue/dist/vue.esm-bundler.js' }],
  },
  build: {
    outDir: 'www/build',
    manifest: 'manifest.json',
    rollupOptions: { input: 'src/main.js' },
  },
});
