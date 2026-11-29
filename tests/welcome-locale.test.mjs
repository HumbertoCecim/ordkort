import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { browser, read } from './helpers.mjs';

function firstVisit(locales) {
  const result = browser(['public/js/i18n/en.js', 'public/js/i18n/ru.js', 'public/js/i18n/welcome.js'], {
    config: { defaultUiLanguage: 'pt', uiVersion: 9 },
  });
  result.ctx.navigator = { languages: locales, language: locales[0] };
  vm.runInContext(read('public/js/i18n.js'), result.ctx);
  return result.App;
}

test('first-visit interface follows browser preferences and falls back to Portuguese', () => {
  for (const [locales, expected] of [
    [['pt-BR'], 'pt'], [['pt-MZ'], 'pt'], [['pt-PT'], 'pt'],
    [['en-US'], 'en'], [['es-MX'], 'es'], [['ru-RU'], 'ru'],
    [['de-DE', 'es-ES', 'en-US'], 'es'], [['ts-ZA'], 'pt'], [[], 'pt'],
  ]) {
    const A = firstVisit(locales);
    assert.equal(A.i18n.lang(), expected, locales.join(','));
    assert.equal(A.store, undefined, 'detecting display language does not create personal settings');
  }
  assert.equal(firstVisit(['pt-MZ']).t('onb.start'), 'Começar');
  assert.equal(firstVisit(['en-US']).t('onb.start'), 'Get started');
  assert.equal(firstVisit(['es-ES']).t('onb.start'), 'Empezar');
});

test('saved interface and native preferences override first-visit detection', () => {
  const A = firstVisit(['pt-BR']);
  A.store = { settings: { ui: 'en', native: 'pl' } };
  assert.equal(A.i18n.lang(), 'en');
  delete A.store.settings.ui;
  assert.equal(A.i18n.lang(), 'pl');
  assert.equal(A.store.settings.native, 'pl');
});

test('static welcome copy never triggers AI before setup or blocks a later full translation', async () => {
  const A = firstVisit(['pt-MZ']);
  assert.equal(A.i18n.has('pt'), false, 'welcome copy is partial');
  let cacheReads = 0, renders = 0;
  A.store = { ready: false, settings: null, kvGet: () => { cacheReads++; return JSON.stringify({ 'onb.start': 'Tradução completa em cache' }); } };
  A.route = () => renders++;
  await A.i18n.ensure();
  assert.equal(cacheReads, 0, 'there is no translation or cache request before setup');
  A.store.ready = true;
  A.store.settings = { native: 'pt' };
  await A.i18n.ensure();
  assert.equal(cacheReads, 1, 'welcome copy does not suppress the normal translation loader');
  assert.equal(renders, 1);
  assert.equal(A.i18n.has('pt'), true);
  assert.equal(A.t('onb.start'), 'Tradução completa em cache');
});
