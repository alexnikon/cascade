import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

async function methods(file, name) {
  const source = (await readFile(new URL(`./www/js/${file}`, import.meta.url), 'utf8'))
    .replace("import { i18n } from './i18n.js';", 'const i18n = {};');
  return (await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`))[name];
}
const interfaces = await methods('interfaces.js', 'interfaceMethods');
const settings = await methods('settings.js', 'settingsMethods');

test('AWG 3.1 templates populate both flags in interface create and edit forms', () => {
  const context = {
    ...interfaces, ...settings,
    interfaceCreate: { protocol: 'amneziawg-3.1', settings: {} },
    interfaceEdit: { protocol: 'amneziawg-3.1', settings: {} },
    templates: [
      { id: 'enabled', protocolVersion: '3.1', randomTrailers: true, disableCookies: true },
      { id: 'disabled', protocolVersion: '3.1', randomTrailers: false, disableCookies: false },
    ],
    showToast: message => assert.fail(message),
  };
  for (const template of context.templates) {
    context.onInterfaceTemplateSelect(template.id);
    context.onEditInterfaceTemplateSelect(template.id);
    for (const form of [context.interfaceCreate, context.interfaceEdit]) {
      assert.equal(form.settings.randomTrailers, template.randomTrailers);
      assert.equal(form.settings.disableCookies, template.disableCookies);
    }
  }
});

for (const version of ['2.0', '3.1']) {
  for (const mtu of [0, 1380]) {
    test(`AWG ${version}: generation and template selection preserve interface MTU ${mtu}`, async () => {
      const calls = [];
      const context = {
        ...interfaces, ...settings,
        interfaceCreate: { protocol: `amneziawg-${version}`, mtu, settings: {} },
        templates: [{ id: 'profile', protocolVersion: version, mtu: 1500, jc: 7, h1: '1-2' }],
        api: { generateTemplate: async options => {
          calls.push(options);
          return { params: { jc: 5, h1: '3-4' }, mtu: version === '3.1' ? 1280 : 1500 };
        } },
        showToast: () => {},
      };
      await context.generateAndFillInterfaceParams();
      assert.equal(calls[0].protocolVersion, version);
      assert.equal(context.interfaceCreate.settings.jc, 5);
      assert.equal(context.interfaceCreate.mtu, mtu);
      context.onInterfaceTemplateSelect('profile');
      assert.equal(context.interfaceCreate.settings.jc, 7);
      assert.equal(context.interfaceCreate.mtu, mtu);
    });
  }
}

test('opening a new form resets a prior explicit MTU to auto', () => {
  const context = {
    ...interfaces,
    interfaceCreate: { mtu: 1500 },
    generateHeaderProtectionKey: () => 'test-key',
  };
  context._resetInterfaceCreate();
  assert.equal(context.interfaceCreate.mtu, 0);
});
