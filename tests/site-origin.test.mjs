// A self-host must return links to its own database and keep API fallback local.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { read } from './helpers.mjs';
import { DEFAULT_SITE_URL, siteURL } from '../src/core/site.js';
import * as mcp from '../src/mcp.js';
import { describe } from '../src/decks/preview.js';
import worker from '../src/worker.js';

const SITE = 'https://ordkort.humbertocljunior.workers.dev';

test('deployment origin is optional, normalized and HTTP-only', () => {
  assert.equal(siteURL(), DEFAULT_SITE_URL);
  assert.equal(siteURL({ SITE_URL: SITE + '/' }), SITE);
  assert.equal(siteURL({ SITE_URL: 'http://localhost:8787/' }), 'http://localhost:8787');
  assert.throws(() => siteURL({ SITE_URL: 'javascript:alert(1)' }), /HTTP/);
});

test('MCP discovery and initialize describe the self-host while retaining attribution', async () => {
  const env = { SITE_URL: SITE };
  assert.equal(mcp.serverCard().transport.url, DEFAULT_SITE_URL + '/mcp');
  assert.equal(mcp.serverCard(env).transport.url, SITE + '/mcp');
  assert.equal(mcp.serverCard(env).websiteUrl, SITE);
  assert.equal(mcp.aiCatalog(env).entries[0].url, SITE + '/mcp/server-card');
  assert.equal(mcp.aiCatalog(env).entries[0].identifier, 'urn:air:ordkort.humbertocljunior.workers.dev:mcp:ordkort');
  const response = await mcp.handle(new Request(SITE + '/mcp', {
    method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }),
  }), env, 'test');
  const { result } = await response.json();
  assert.ok(result.instructions.includes(SITE));
  assert.ok(result.instructions.includes('Powered by ordkort.com'));
  const get = await mcp.handle(new Request(SITE + '/mcp'), env, 'test');
  assert.equal((await get.json()).mcp, SITE + '/mcp');
});

test('a self-host does not advertise the upstream publisher registry key', async () => {
  const request = new Request(SITE + '/.well-known/mcp-registry-auth');
  assert.equal((await worker.fetch(request, { SITE_URL: SITE })).status, 404);
  assert.equal((await worker.fetch(request, {})).status, 200);
});

test('MCP-created decks and designs point at the deployment that stores them', async () => {
  const shares = new Map();
  const env = { SITE_URL: SITE, DB: { prepare: (sql) => ({ bind: (...args) => ({
    first: async () => ({ n: 1 }),
    run: async () => {
      if (sql.startsWith('INSERT OR IGNORE INTO shares')) shares.set(args[0], JSON.parse(args[1]));
      return { meta: { changes: 1 } };
    },
  }) }) } };
  for (const [name, args, path] of [
    ['create_deck', { title: 'Meu teste', target: 'en', native: 'pt', cards: [{ term: 'peace', translation: 'paz' }] }, 's'],
    ['create_design', { name: 'Meu visual', front_html: '<b>{{term}}</b>' }, 'look'],
  ]) {
    const response = await mcp.handle(new Request(SITE + '/mcp', {
      method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
    }), env, 'test');
    const { result } = await response.json();
    assert.equal(result.isError, undefined);
    const url = new URL(result.structuredContent.url);
    assert.equal(url.origin, SITE);
    assert.equal(url.pathname.split('/')[1], path);
    assert.ok(shares.has(url.pathname.split('/')[2]), 'the link names a share saved in this deployment');
  }
});

test('share previews use the configured origin for their own pictures', () => {
  const data = { title: 'Teste', target: 'en', native: 'pt', words: [{ term: 'peace', tr: 'paz' }], cover: 'data:image/png;base64,AA==' };
  assert.equal(describe('s', 'ABCD1234', data, { SITE_URL: SITE }).image, SITE + '/s/ABCD1234/cover');
  assert.equal(describe('look', 'ABCD1234', { name: 'Teste' }, { SITE_URL: SITE }).image, SITE + '/og.jpg');
});

test('self-host CORS permits its own origin and rejects the upstream origin', async () => {
  const env = { SITE_URL: SITE };
  const preflight = (origin) => worker.fetch(new Request('https://other-worker.example/api/words', { method: 'OPTIONS', headers: { Origin: origin } }), env);
  const own = await preflight(SITE);
  assert.equal(own.status, 204);
  assert.equal(own.headers.get('Access-Control-Allow-Origin'), SITE);
  assert.equal((await preflight(DEFAULT_SITE_URL)).status, 403);
});

test('browser self-host config disables upstream fallback without changing the upstream deployment', () => {
  const configAt = (origin) => {
    const ctx = vm.createContext({ location: { origin } });
    ctx.window = ctx;
    vm.runInContext(read('public/js/config.js'), ctx);
    return ctx.App.config;
  };
  const own = configAt(SITE);
  assert.equal(own.site, SITE);
  assert.equal(own.spareApi, '');
  assert.equal(configAt(DEFAULT_SITE_URL).spareApi, 'https://ordkort.monkeyminiversion.workers.dev');
});
