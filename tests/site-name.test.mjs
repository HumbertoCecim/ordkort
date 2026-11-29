// A self-host may rename the interface without changing storage or MCP contracts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SITE_NAME, siteName } from '../src/core/site.js';
import * as mcp from '../src/mcp.js';
import { describe } from '../src/decks/preview.js';

const env = {
  SITE_URL: 'https://kumbuka.pages.dev', SITE_NAME: 'Kumbuka',
  DB: { prepare: () => ({ bind: () => ({ first: async () => ({ n: 1 }) }) }) },
};
const names = ['list_languages', 'list_topics', 'ready_words', 'find_pictures', 'design_guide', 'create_deck', 'create_design'];
async function rpc(method, params = {}, settings = env) {
  const response = await mcp.handle(new Request(env.SITE_URL + '/mcp', {
    method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  }), settings, 'brand-test');
  return (await response.json()).result;
}

test('the optional display name defaults to Ordkort and trims explicit names', () => {
  assert.equal(DEFAULT_SITE_NAME, 'Ordkort');
  for (const settings of [undefined, {}, { SITE_NAME: '' }, { SITE_NAME: '   ' }, { SITE_NAME: 7 }]) assert.equal(siteName(settings), 'Ordkort');
  assert.equal(siteName({ SITE_NAME: '  Kumbuka  ' }), 'Kumbuka');
});

test('MCP initialize personalizes display prose while retaining the technical identity and upstream credit', async () => {
  const result = await rpc('initialize');
  assert.equal(result.serverInfo.title, 'Kumbuka');
  assert.equal(result.serverInfo.name, 'ordkort');
  assert.ok(result.instructions.startsWith('Kumbuka (https://kumbuka.pages.dev)'));
  assert.ok(result.instructions.includes('Powered by ordkort.com'));
  assert.equal((await rpc('initialize', {}, {})).serverInfo.title, 'Ordkort', 'the upstream default remains compatible');
  const literal = await rpc('initialize', {}, { ...env, SITE_NAME: 'Learn $&' });
  assert.ok(literal.instructions.startsWith('Learn $& ('), 'a display name is literal text, not replacement syntax');
});

test('MCP tools and design guide use the display name without renaming tools or mutating defaults', async () => {
  const result = await rpc('tools/list');
  assert.deepEqual(result.tools.map((tool) => tool.name), names);
  assert.match(result.tools.find((tool) => tool.name === 'create_deck').description, /Kumbuka shows the deck/);
  assert.match(result.tools.find((tool) => tool.name === 'create_design').description, /look for Kumbuka/);
  assert.match((await rpc('tools/list', {}, {})).tools[0].description, /Ordkort/);
  const guide = await rpc('tools/call', { name: 'design_guide' });
  assert.match(guide.content[0].text, /^# Designing a look for Kumbuka/);
  assert.match(guide.content[0].text, /var\(--card-image\)/, 'CSS API examples remain unchanged');
});

test('MCP discovery keeps its original protocol IDs, documentation and attribution', async () => {
  const card = mcp.serverCard(env), catalog = mcp.aiCatalog(env);
  assert.equal(card.serverInfo.title, 'Kumbuka');
  assert.equal(card.serverInfo.name, 'ordkort');
  assert.match(card.description, /designs for Kumbuka/);
  assert.ok(card.instructions.includes('Powered by ordkort.com'));
  assert.equal(card.documentationUrl, 'https://github.com/silicq/ordkort#mcp');
  assert.deepEqual(card.tools.map((tool) => tool.name), names);
  assert.equal(catalog.entries[0].displayName, 'Kumbuka MCP server');
  assert.equal(catalog.entries[0].identifier, 'urn:air:kumbuka.pages.dev:mcp:ordkort');
  assert.match(catalog.entries[0].description, /for Kumbuka/);
  const get = await mcp.handle(new Request(env.SITE_URL + '/mcp'), env, 'brand-test');
  const body = await get.json();
  assert.equal(body.title, 'Kumbuka');
  assert.equal(body.name, 'ordkort');
  assert.equal(body.docs, 'https://github.com/silicq/ordkort#mcp');
});

test('share previews use the configured display name and preserve authored titles', () => {
  const deck = { target: 'en', native: 'pt', words: [{ term: 'peace', tr: 'paz' }] };
  assert.match(describe('s', 'ABCD1234', deck, env).title, /^Kumbuka:/);
  assert.match(describe('s', 'ABCD1234', deck).title, /^Ordkort:/);
  const look = describe('look', 'ABCD1234', { name: 'Meu visual' }, env);
  assert.equal(look.title, '🎨 Meu visual — a look for Kumbuka');
  assert.match(look.description, /^A look for Kumbuka flashcards/);
  assert.equal(look.image, env.SITE_URL + '/og.jpg');
  assert.equal(describe('look', 'ABCD1234', {}, env).alt, 'Kumbuka');
  assert.match(describe('s', 'ABCD1234', { ...deck, title: 'Notas sobre Ordkort' }, env).title, /^Notas sobre Ordkort:/, 'personal material is not rewritten as branding');
});
