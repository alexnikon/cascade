(() => {
  'use strict';

  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;

  const workers = navigator.serviceWorker;
  const notice = document.getElementById('pwa-update');
  if (!notice) return;
  const message = document.getElementById('pwa-update-message');
  const reload = document.getElementById('pwa-update-reload');
  const later = document.getElementById('pwa-update-later');
  let registration;
  let originalController = workers.controller;
  let available;
  let dismissed;
  let activating;
  let activationTimer;
  let lastCheck = 0;

  function showUpdate(worker) {
    if (!worker || worker === dismissed) return;
    available = worker;
    notice.hidden = false;
  }

  workers.addEventListener('controllerchange', () => {
    const controller = workers.controller;
    if (!controller) return;
    if (controller === activating) {
      clearTimeout(activationTimer);
      window.location.reload();
      return;
    }
    if (originalController && controller !== originalController) showUpdate(controller);
    originalController ||= controller;
  });

  later.addEventListener('click', () => {
    dismissed = available;
    notice.hidden = true;
  });

  reload.addEventListener('click', () => {
    if (!navigator.onLine) {
      message.textContent = 'Reconnect to reload Cascade.';
      return;
    }
    if (!window.confirm('Reload Cascade? Unsaved changes in this tab will be lost.')) return;

    const waiting = registration?.waiting;
    if (!waiting) {
      window.location.reload();
      return;
    }
    activating = waiting;
    reload.disabled = true;
    later.disabled = true;
    message.textContent = 'Applying web app update…';
    activationTimer = setTimeout(() => {
      activating = null;
      reload.disabled = false;
      later.disabled = false;
      message.textContent = 'Update ready. Try reloading again.';
    }, 8000);
    waiting.postMessage('CASCADE_ACTIVATE_UPDATE');
  });

  function checkForUpdate() {
    if (!registration || !navigator.onLine || Date.now() - lastCheck < 60_000) return;
    lastCheck = Date.now();
    registration.update().catch(() => {});
  }

  window.addEventListener('load', async () => {
    try {
      const serviceWorkerURL = new URL('./sw.js', window.location.href);
      registration = await workers.register(serviceWorkerURL, { updateViaCache: 'none' });
      if (workers.controller) showUpdate(registration.waiting);
      function observeInstall() {
        const installing = registration.installing;
        function showIfInstalled() {
          if (installing?.state === 'installed' && workers.controller) showUpdate(installing);
        }
        installing?.addEventListener('statechange', showIfInstalled);
        showIfInstalled();
      }
      registration.addEventListener('updatefound', observeInstall);
      observeInstall();
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) checkForUpdate();
      });
      window.addEventListener('online', checkForUpdate);
      setInterval(() => {
        if (!document.hidden) checkForUpdate();
      }, 15 * 60_000);
    } catch (error) {
      console.warn('[Cascade PWA] Service worker registration failed', error);
    }
  });
})();
