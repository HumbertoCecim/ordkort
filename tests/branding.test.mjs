import test from 'node:test';
import assert from 'node:assert/strict';
import { browser } from './helpers.mjs';

test('self-host copy uses its brand and MCP address without rewriting personal text', () => {
  const { App: A } = browser(['public/js/i18n/en.js', 'public/js/i18n.js'], {
    config: { brandName: 'Kumbuka', site: 'https://kumbuka.pages.dev' },
  });
  assert.ok(A.t('set.about_text').startsWith('Kumbuka'));
  assert.ok(A.t('about.mcp_p').includes('kumbuka.pages.dev/mcp'));
  A.i18nData.en['test.personal'] = 'Ordkort: {title}';
  assert.equal(A.t('test.personal', { title: 'My Ordkort research' }), 'Kumbuka: My Ordkort research');
  assert.equal(A.i18nData.en['test.personal'], 'Ordkort: {title}');
  assert.equal(A.config.storageKey, 'ordkort.v1');
  assert.equal(A.config.syncKey, 'ordkort.sync.v1');
});
