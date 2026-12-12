import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { reactive, nextTick as tick } from 'vue';
import test from 'node:test';

const source = await readFile(new URL('www/js/auth.js', import.meta.url), 'utf8');
const { authMethods } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);

function fixture() {
  const messages = [];
  let blurred = 0;
  globalThis.document = {
    activeElement: { id: 'totp-code', blur() { blurred++; } },
    getElementById: () => null,
  };
  const app = reactive({
    authenticated: false, totpRequired: true, totpCode: '', lastAutoTOTP: '',
    authenticating: false, username: 'owner', password: 'secret', remember: false,
    ...authMethods,
    _loginRequestWithDelay: request => request(),
    showToast: message => messages.push(message),
    refresh: async () => {}, loadTunnelInterfaces: async () => {}, refreshAllPeers() {},
    loadSettings() {}, loadClientGroups() {}, loadUsers() {}, loadCurrentUser() {},
    loadRemotes() {}, loadDashboard() {}, metricsStartPoller() {},
  });
  app.api = { getSession: async () => ({ authenticated: true, requiresPassword: true }) };
  return { app, messages, blurred: () => blurred };
}

test('TOTP leaves the password form hidden until session confirmation', async () => {
  const f = fixture();
  f.app.totpCode = '123456';
  f.app.api.verifyTOTP = async () => {};
  let confirm;
  f.app.api.getSession = () => new Promise(resolve => { confirm = resolve; });
  const pending = f.app.loginStep2();
  await tick();
  assert.equal(f.app.totpRequired, true);
  assert.equal(f.app.authenticated, false);
  confirm({ authenticated: true, requiresPassword: true });
  await pending;
  await tick();
  assert.equal(f.app.authenticated, true);
  assert.equal(f.app.totpRequired, false);
  assert.equal(f.app.totpCode, '');
  assert.equal(f.blurred(), 1);
});

test('complete input submits once, failed unchanged input does not loop, manual retry works', async () => {
  const f = fixture();
  let calls = 0;
  f.app.api.verifyTOTP = async () => { calls++; throw new Error('Invalid code'); };
  const input = value => f.app.onTOTPInput({ target: { value } });
  input('12345');
  assert.equal(calls, 0);
  input('123456');
  input('123456');
  await tick();
  assert.equal(calls, 1);
  assert.equal(f.app.totpRequired, true);
  assert.equal(f.app.totpCode, '123456');
  assert.deepEqual(f.messages, ['Invalid code']);
  input('123456');
  await tick();
  assert.equal(calls, 1);
  await f.app.loginStep2();
  assert.equal(calls, 2);
  input('123457');
  await tick();
  assert.equal(calls, 3);
  input('12345');
  input('123457');
  await tick();
  assert.equal(calls, 4);
});

test('failed session confirmation keeps TOTP visible', async () => {
  const f = fixture();
  f.app.totpCode = '123456';
  f.app.api.verifyTOTP = async () => {};
  f.app.api.getSession = async () => { throw new Error('Offline'); };
  await f.app.loginStep2();
  await tick();
  assert.equal(f.app.authenticated, false);
  assert.equal(f.app.totpRequired, true);
  assert.equal(f.app.totpCode, '123456');
});

test('returning to password login clears the TOTP fields', () => {
  const f = fixture();
  f.app.totpCode = '123456';
  f.app.lastAutoTOTP = '123456';
  f.app.backToLogin();
  assert.equal(f.app.totpRequired, false);
  assert.equal(f.app.totpCode, '');
  assert.equal(f.app.lastAutoTOTP, '');
});

test('password login keeps autofill DOM values and supports both auth paths', async () => {
  for (const totp of [true, false]) {
    const f = fixture();
    f.app.totpRequired = false;
    await tick();
    globalThis.document.getElementById = id => ({ value: id === 'login-username' ? ' autofilled ' : 'password' });
    f.app.api.createSession = async credentials => {
      assert.equal(credentials.username, 'autofilled');
      assert.equal(credentials.password, 'password');
      return { totp_required: totp };
    };
    await f.app.login();
    await tick();
    assert.equal(f.app.authenticated, !totp);
    assert.equal(f.app.totpRequired, totp);
    assert.equal(f.app.password, '');
  }
});

test('session restore starts app data only for an authenticated account', async () => {
  const cases = [
    [{ authenticated: true, requiresPassword: false }, [true, true, false, '', 0]],
    [{ authenticated: false, requiresPassword: true }, [false, false, false, '', 0]],
    [{ authenticated: false, requiresPassword: true, totp_pending: true, username: 'owner' }, [false, false, true, 'owner', 0]],
    [{ authenticated: true, requiresPassword: true }, [true, false, false, '', 1]],
  ];
  for (const [session, expected] of cases) {
    let starts = 0;
    const app = {
      ...authMethods,
      authenticated: null,
      username: '',
      api: { async getSession() { return session; } },
      startSessionData() { starts++; },
    };
    await app.restoreSession();
    assert.deepEqual([app.authenticated, app.showFirstRunSetup, app.totpRequired, app.username, starts], expected);
  }
});

test('session restore exposes a failure and retries without overlapping requests', async () => {
  let requests = 0;
  let fail;
  const app = {
    ...authMethods,
    authenticated: null,
    api: {
      getSession() {
        requests++;
        if (requests === 1) return new Promise((_, reject) => { fail = reject; });
        return Promise.resolve({ authenticated: false, requiresPassword: true });
      },
    },
  };
  const pending = app.restoreSession();
  await app.restoreSession();
  assert.equal(requests, 1);
  fail(new Error('Offline'));
  await pending;
  assert.equal(app.authenticated, null);
  assert.equal(app.sessionError, 'Offline');
  await app.restoreSession();
  assert.equal(requests, 2);
  assert.equal(app.authenticated, false);
  assert.equal(app.sessionError, '');
});

test('background version load updates the sidebar state without a toast', async () => {
  const source = await readFile(new URL('www/js/interfaces.js', import.meta.url), 'utf8');
  const { interfaceMethods } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
  const originalFetch = globalThis.fetch;
  const messages = [];
  const version = { updateAvailable: true, latestVersion: 'v99.0.0' };
  globalThis.fetch = async () => ({ ok: true, json: async () => version });
  try {
    const app = { versionInfo: null, showToast: message => messages.push(message) };
    await interfaceMethods.loadVersionInfo.call(app);
    assert.equal(app.versionInfo, version);
    assert.deepEqual(messages, []);
    await interfaceMethods.checkForUpdates.call(app);
    assert.deepEqual(messages, ['Update available: v99.0.0']);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
