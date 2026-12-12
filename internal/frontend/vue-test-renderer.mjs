import { createRenderer } from 'vue';

// These tests exercise Vue's Options API and watchers without a browser DOM.
export function mountOptions(options) {
  const renderer = createRenderer({
    createComment: () => ({}),
    insert() {},
    remove() {},
    parentNode: () => null,
  });
  const app = renderer.createApp({ ...options, render: () => null });
  return { state: app.mount({}), unmount: () => app.unmount() };
}
