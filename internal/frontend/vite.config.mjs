import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [tailwindcss(), vue()],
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
