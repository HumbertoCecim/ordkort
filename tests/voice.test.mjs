// A voice for cards without a recording (src/sources/voice.js): a native speaker's recording from the word's Wiktionary page
// (its own language's section only), kept for everybody, else Workers AI's synthetic voice (MeloTTS) within a daily
// budget, for the languages it speaks. Wiktionary, Commons and Workers AI are small fakes here: no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { audioOf } from '../src/sources/wiktionary.js';
import { tts, singleWord, smallWav, MELO } from '../src/sources/voice.js';
import { cacheForget } from '../src/core/db.js';
import { browser } from './helpers.mjs';

const PAGE = `<div class="mw-parser-output">
<h2 id="Danish">Danish</h2>
<h3 id="Pronunciation">Pronunciation</h3>
<ul><li><span><audio id="mwe_player_0" controls="" data-mwtitle="Da-hus.ogg"><source src="//upload.wikimedia.org/wikipedia/commons/a/aa/Da-hus.ogg" type="audio/ogg; codecs=&quot;vorbis&quot;" /><source src="//upload.wikimedia.org/wikipedia/commons/transcoded/a/aa/Da-hus.ogg/Da-hus.ogg.mp3" type="audio/mpeg" /></audio></span></li></ul>
<p><span class="headword-line"><strong class="Latn headword" lang="da">hus</strong> n</span></p>
<h2 id="Norwegian_Bokmål">Norwegian Bokmål</h2>
<h3 id="Pronunciation_2">Pronunciation</h3>
<ul><li><span><audio id="mwe_player_1" controls="" data-mwtitle="LL-Q25167 (nob)-Telaneo-hus.wav"><source src="//upload.wikimedia.org/wikipedia/commons/8/8a/LL-Q25167_%28nob%29-Telaneo-hus.wav" type="audio/wav; codecs=&quot;1&quot;" /><source src="//upload.wikimedia.org/wikipedia/commons/transcoded/8/8a/LL-Q25167_%28nob%29-Telaneo-hus.wav/LL-Q25167_%28nob%29-Telaneo-hus.wav.mp3" type="audio/mpeg" /></audio></span></li></ul>
<p><span class="headword-line"><strong class="Latn headword" lang="nb">hus</strong> n</span></p>
<h2 id="Swedish">Swedish</h2>
<p><span class="headword-line"><strong class="Latn headword" lang="sv">hus</strong> n</span></p>
</div>`;

test('a recording is taken from the word’s own language, as the MP3 Commons makes', () => {
  assert.deepEqual(audioOf(PAGE, 'nb'), {
    url: 'https://upload.wikimedia.org/wikipedia/commons/transcoded/8/8a/LL-Q25167_%28nob%29-Telaneo-hus.wav/LL-Q25167_%28nob%29-Telaneo-hus.wav.mp3',
    file: 'LL-Q25167 (nob)-Telaneo-hus.wav',
  });
  assert.match(audioOf(PAGE, 'da').url, /Da-hus\.ogg\.mp3$/);
  assert.equal(audioOf(PAGE, 'sv'), null, 'Swedish has no recording here: not the Norwegian one');
  assert.equal(audioOf(PAGE, 'de'), null, 'no German section at all');
});

test('a recording is looked up for one word, with its article or "to" at most', () => {
  assert.equal(singleWord('et hus'), 'hus');
  assert.equal(singleWord('å spise'), 'spise');
  assert.equal(singleWord('der Hund'), 'Hund');
  assert.equal(singleWord('hus'), 'hus');
  assert.equal(singleWord('Hun er ikke så ung'), '', 'a sentence: no word recording fits it');
});

// a D1 with just what the cache and the counters use
function db() {
  const cache = new Map(), hits = new Map();
  return {
    cache, hits,
    prepare: (sql) => ({
      bind: (...a) => ({
        first: async () => {
          if (/FROM cache/.test(sql)) return cache.get(a[0]) || null;
          if (/INSERT INTO hits/.test(sql)) { const n = (hits.get(a[0]) || 0) + a[1]; hits.set(a[0], n); return { n }; }
          return null;
        },
        run: async () => { if (/INSERT INTO cache/.test(sql)) cache.set(a[0], { v: a[1], t: a[2] }); return {}; },
      }),
    }),
  };
}
const MP3 = new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0, 1, 2, 3]);
function fake() {
  const calls = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    const u = new URL(url);
    calls.push(u.host + (opts.method === 'POST' ? ' POST' : ''));
    if (u.host === 'en.wiktionary.org') return new Response(JSON.stringify({ parse: { text: u.searchParams.get('page') === 'hus' ? PAGE : '<p>nothing</p>' } }));
    if (u.host === 'upload.wikimedia.org') return new Response(MP3, { headers: { 'Content-Type': 'audio/mpeg' } });
    return new Response('', { status: 404 });
  };
  return { calls, restore: () => { globalThis.fetch = real; } };
}
const ask = (env, l, q) => tts(new Request(`https://ordkort.test/api/tts?l=${l}&q=${encodeURIComponent(q)}`), env, 'k');

test('a word with a speaker on Wiktionary: that recording, kept for everybody', async () => {
  const f = fake();
  try {
    const env = { DB: db() };
    let r = await ask(env, 'nb', 'et hus');
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('Content-Type'), 'audio/mpeg');
    assert.deepEqual([...new Uint8Array(await r.arrayBuffer())], [...MP3]);
    assert.match(decodeURIComponent(r.headers.get('X-Voice-By')), /Telaneo-hus\.wav \(Wikimedia Commons\)/, 'whom to credit');
    const n = f.calls.length;
    r = await ask(env, 'nb', 'ET HUS');
    assert.equal(r.status, 200);
    assert.equal(f.calls.length, n, 'the second time, nothing is fetched');
  } finally { f.restore(); }
});

// a WAV as MeloTTS makes it: 44.1 kHz, 16-bit mono, `quiet` seconds of silence, then a tone, then silence again
function wav({ rate = 44100, bits = 16, lead = 0.3, tone = 0.2, tail = 0.4, level = 5000 } = {}) {
  const n = Math.round(rate * (lead + tone + tail)), size = n * (bits / 8);
  const b = Buffer.alloc(44 + size);
  b.write('RIFF', 0); b.writeUInt32LE(36 + size, 4); b.write('WAVE', 8);
  b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * bits / 8, 28); b.writeUInt16LE(bits / 8, 32); b.writeUInt16LE(bits, 34);
  b.write('data', 36); b.writeUInt32LE(size, 40);
  if (bits === 16) {
    const from = Math.round(rate * lead), to = from + Math.round(rate * tone);
    for (let i = from; i < to; i++) b.writeInt16LE(Math.round(level * Math.sin(i / 8)), 44 + 2 * i);
  }
  return new Uint8Array(b);
}
const info = (bytes) => {
  const b = Buffer.from(bytes);
  return { rate: b.readUInt32LE(24), seconds: b.readUInt32LE(40) / 2 / b.readUInt32LE(24), size: b.length, riff: b.readUInt32LE(4) + 8 };
};

test('a synthetic voice loses its silence and half its samples: about a quarter of the size, the word whole', () => {
  const big = wav();
  const small = info(smallWav(big));
  assert.equal(small.rate, 22050);
  assert.ok(Math.abs(small.seconds - (0.2 + 2 * 0.08)) < 0.01, `the tone and a little around it: ${small.seconds}`);
  assert.equal(small.riff, small.size, 'the header says the size it has');
  assert.ok(small.size < big.length / 4, `${small.size} of ${big.length}`);
  assert.equal(smallWav(wav({ level: 0 })), null, 'silence only: no voice');
  assert.equal(smallWav(new TextEncoder().encode('not a wav at all, just some text here and more of it')), null);
  const eight = wav({ bits: 8 });
  assert.equal(smallWav(eight), eight, 'a WAV of another shape is left as it is');
});

// Workers AI as the Worker sees it (env.AI): MeloTTS answers { audio: base64 WAV }
function workersAI() {
  const calls = [];
  return { calls, run: async (model, input) => { calls.push({ model, ...input }); return { audio: Buffer.from(wav()).toString('base64') }; } };
}

test('without a speaker: Workers AI speaks the languages MeloTTS knows, within the day’s characters; else nothing', async () => {
  const f = fake();
  try {
    const before = { DB: db() };
    let r = await ask(before, 'en', 'She is not as young as she looks.');
    assert.equal(r.status, 404, 'no Workers AI here: the device’s voice speaks');

    const AI = workersAI();
    const env = { DB: db(), AI, TTS_DAILY_CHARS: '60' };
    r = await ask(env, 'en', 'She is not as young as she looks.');
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('Content-Type'), 'audio/wav');
    assert.equal(decodeURIComponent(r.headers.get('X-Voice-By')), 'MeloTTS (Workers AI)');
    assert.equal(info(new Uint8Array(await r.arrayBuffer())).rate, 22050, 'made smaller');
    assert.deepEqual(AI.calls[0], { model: '@cf/myshell-ai/melotts', prompt: 'She is not as young as she looks.', lang: 'en' });
    assert.equal(env.DB.cache.size, 0, 'a synthetic voice is not kept in the database');

    r = await ask(env, 'ja', 'いえ');
    assert.equal(r.status, 200);
    assert.equal(AI.calls.at(-1).lang, 'jp', 'MeloTTS’s own code for Japanese');
    assert.deepEqual(Object.keys(MELO).sort(), ['en', 'es', 'fr', 'ja', 'ko', 'zh']);

    const n = AI.calls.length;
    r = await ask(env, 'nb', 'Hun er ikke så ung som hun ser ut.');
    assert.equal(r.status, 404, 'a language MeloTTS does not speak: the device’s voice');
    assert.equal(AI.calls.length, n, 'and Workers AI is not asked');

    r = await ask(env, 'en', 'We live in a red house by the sea.');
    assert.equal(r.status, 404, 'over the day’s 60 characters');
    assert.equal(AI.calls.length, n, 'refused before Workers AI is asked');
  } finally { f.restore(); }
});

test('a synthetic voice is kept in Cloudflare’s cache of the place, and served from there next time', async () => {
  const f = fake();
  const store = new Map();
  const hadCaches = 'caches' in globalThis, real = globalThis.caches;
  globalThis.caches = { default: { match: async (req) => store.get(req.url)?.clone() || undefined, put: async (req, res) => { store.set(req.url, res); } } };
  try {
    const AI = workersAI();
    const env = { DB: db(), AI };
    assert.equal((await ask(env, 'fr', 'une maison')).status, 200);
    assert.equal(store.size, 1);
    const again = await ask(env, 'fr', 'une maison');
    assert.equal(again.status, 200);
    assert.equal(again.headers.get('Content-Type'), 'audio/wav');
    assert.equal(AI.calls.length, 1, 'made once');
  } finally {
    f.restore();
    if (hadCaches) globalThis.caches = real; else delete globalThis.caches;
  }
});

test('optional Aura streams MP3 for English, respects the budget, and leaves other languages to the device', async () => {
  const f = fake(), calls = [];
  const text = 'We live here.';
  const AI = { run: async (model, input) => {
    calls.push({ model, ...input });
    return new ReadableStream({ start(c) { c.enqueue(MP3); c.close(); } });
  } };
  const env = { DB: db(), AI, TTS_MODEL: '@cf/deepgram/aura-2-en', TTS_LANG: 'en', TTS_DAILY_CHARS: String(text.length) };
  try {
    const r = await ask(env, 'en', text);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('Content-Type'), 'audio/mpeg');
    assert.equal(decodeURIComponent(r.headers.get('X-Voice-By')), 'Aura-2 (Workers AI)');
    assert.deepEqual(new Uint8Array(await r.arrayBuffer()), MP3);
    assert.deepEqual(calls, [{ model: env.TTS_MODEL, text, encoding: 'mp3' }]);
    assert.equal(env.DB.cache.size, 0, 'synthetic audio stays out of D1');
    assert.equal((await ask(env, 'en', 'Another sentence.')).status, 404, 'daily characters exhausted');
    assert.equal((await ask(env, 'fr', 'Nous habitons ici.')).status, 404, 'the English model must not speak French');
    assert.equal(calls.length, 1);
    assert.equal((await ask({ ...env, TTS_MODEL: 'unsupported', TTS_DAILY_CHARS: '100' }, 'en', text)).status, 404);
    assert.equal(calls.length, 1, 'unknown models are not called with a guessed payload');
  } finally { f.restore(); }
});

test('Aura stops an oversized stream at 1 MB and handles empty or failed output gracefully', async () => {
  let pulled = 0, cancelled = false;
  const stream = new ReadableStream({
    pull(c) { pulled++; c.enqueue(new Uint8Array(64 * 1024)); },
    cancel() { cancelled = true; },
  });
  const env = { DB: db(), TTS_MODEL: '@cf/deepgram/aura-2-en', TTS_LANG: 'en', AI: { run: async () => stream } };
  assert.equal((await ask(env, 'en', 'A long sentence.')).status, 404);
  assert.equal(cancelled, true);
  assert.ok(pulled <= 18, 'the rest of the stream is never buffered');
  for (const output of [null, new ReadableStream({ start(c) { c.close(); } })]) {
    env.AI.run = async () => output;
    assert.equal((await ask(env, 'en', 'Another sentence.')).status, 404);
  }
  env.AI.run = async () => { throw new Error('unavailable'); };
  assert.equal((await ask(env, 'en', 'Another sentence.')).status, 404);
});

test('Aura and legacy Melo use separate cache keys and each cached voice is reused', async () => {
  const store = new Map(), calls = [];
  const hadCaches = 'caches' in globalThis, real = globalThis.caches;
  globalThis.caches = { default: { match: async (req) => store.get(req.url)?.clone(), put: async (req, res) => store.set(req.url, res) } };
  const env = { DB: db(), AI: { run: async (model) => {
    calls.push(model);
    return model === '@cf/deepgram/aura-2-en'
      ? new ReadableStream({ start(c) { c.enqueue(MP3); c.close(); } })
      : { audio: Buffer.from(wav()).toString('base64') };
  } } };
  try {
    const text = 'We live here.';
    assert.equal((await ask(env, 'en', text)).headers.get('Content-Type'), 'audio/wav');
    const aura = { ...env, TTS_MODEL: '@cf/deepgram/aura-2-en', TTS_LANG: 'en' };
    assert.equal((await ask(aura, 'en', text)).headers.get('Content-Type'), 'audio/mpeg');
    assert.equal(store.size, 2, 'a replacement never reuses stale legacy audio');
    assert.equal((await ask(aura, 'en', text)).headers.get('Content-Type'), 'audio/mpeg');
    assert.equal((await ask(env, 'en', text)).headers.get('Content-Type'), 'audio/wav');
    assert.equal(calls.length, 2);
  } finally {
    if (hadCaches) globalThis.caches = real; else delete globalThis.caches;
  }
});

test('nonsense is refused', async () => {
  assert.equal((await ask({ DB: db() }, 'xx', 'hus').catch((e) => e)).status, 400);
  assert.equal((await ask({ DB: db() }, 'nb', '   ').catch((e) => e)).status, 400);
});

const giggySettings = { GIGGY_API_KEY: 'test-key', GIGGY_TS_VOICE: '69acb5b7-7266-5090-beb3-97598aea77d7' };
const monthlyKey = () => `tts:giggy:credits:${new Date().toISOString().slice(0, 7)}`;
const forgetDB = (DB) => { for (const k of DB.cache.keys()) cacheForget(k); };
function giggyFetch(reply = () => new Response(MP3, { headers: { 'Content-Type': 'audio/mpeg' } })) {
  const f = fake(), upstream = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, init = {}) => {
    if (new URL(url).host !== 'api.giggy.ai') return upstream(url, init);
    calls.push({ text: JSON.parse(init.body).text, voice: JSON.parse(init.body).voice_id, identity: init.headers['Idempotency-Key'] });
    return reply();
  };
  return { calls, restore: f.restore };
}

test('Tsonga Giggy audio survives regional cache misses through D1 without spending more credits', async () => {
  const f = giggyFetch(), DB = db(), env = { ...giggySettings, DB };
  const hadCaches = 'caches' in globalThis, real = globalThis.caches;
  const emptyRegion = () => ({ default: { match: async () => undefined, put: async () => assert.fail('Giggy is stored durably, not only in a regional edge cache') } });
  globalThis.caches = emptyRegion();
  try {
    const first = await ask(env, 'ts', 'Avuxeni vanghana.');
    assert.equal(first.status, 200);
    assert.equal(first.headers.get('Content-Type'), 'audio/mpeg');
    assert.equal(decodeURIComponent(first.headers.get('X-Voice-By')), 'Giggy (Tsonga)');
    assert.deepEqual(new Uint8Array(await first.arrayBuffer()), MP3);
    assert.equal(f.calls.length, 1);
    assert.equal(DB.cache.size, 1, 'the generated MP3 is saved in D1');
    assert.equal(DB.hits.get(monthlyKey()), 10);
    forgetDB(DB); // another Worker isolate has no in-memory memo
    globalThis.caches = emptyRegion(); // another region also has no edge copy
    const second = await ask(env, 'ts', 'Avuxeni vanghana.');
    assert.equal(second.status, 200);
    assert.deepEqual(new Uint8Array(await second.arrayBuffer()), MP3);
    assert.equal(f.calls.length, 1, 'the shared D1 copy prevents regeneration');
    assert.equal(DB.hits.get(monthlyKey()), 10, 'a cached playback spends no provider credits');
  } finally {
    forgetDB(DB); f.restore();
    if (hadCaches) globalThis.caches = real; else delete globalThis.caches;
  }
});

test('the pre-existing Tsonga D1 audio address is retained when Chichewa support is added', async () => {
  const f = giggyFetch(), DB = db(), env = { ...giggySettings, DB, GIGGY_NY_VOICE: 'ny-test-voice' };
  const oldKey = 'tts1:c3c3685d0e7a912d84ac4d2b2c5d6fae';
  DB.cache.set(oldKey, { v: JSON.stringify({ t: 'audio/mpeg', d: Buffer.from(MP3).toString('base64'), by: 'Giggy (Tsonga)', made: true, persist: true }), t: Date.now() });
  cacheForget(oldKey);
  try {
    const response = await ask(env, 'ts', 'Avuxeni vanghana.');
    assert.equal(response.status, 200);
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()), MP3);
    assert.equal(f.calls.length, 0, 'audio generated before Chichewa support is not regenerated');
    assert.equal(DB.hits.get(monthlyKey()), undefined);
  } finally { forgetDB(DB); f.restore(); }
});

test('Chichewa uses its own voice, reuses D1 audio and shares the existing monthly allowance with Tsonga', async () => {
  const f = giggyFetch(), DB = db();
  const env = { ...giggySettings, DB, GIGGY_NY_VOICE: 'a3c7f0b9-752e-4d98-b061-5e347a6cf290', GIGGY_TTS_MONTHLY_CREDITS: '20' };
  try {
    const first = await ask(env, 'ny', 'Moni');
    assert.equal(first.status, 200);
    assert.equal(decodeURIComponent(first.headers.get('X-Voice-By')), 'Giggy (Chichewa/Nyanja)');
    assert.deepEqual(new Uint8Array(await first.arrayBuffer()), MP3);
    assert.equal(f.calls.length, 1);
    assert.equal(f.calls[0].voice, env.GIGGY_NY_VOICE);
    assert.notEqual(f.calls[0].voice, env.GIGGY_TS_VOICE);
    assert.equal(DB.hits.get(monthlyKey()), 10);
    forgetDB(DB);
    assert.equal((await ask(env, 'ny', 'Moni')).status, 200);
    assert.equal(f.calls.length, 1, 'another device reads the same cached Chichewa word');
    assert.equal(DB.hits.get(monthlyKey()), 10, 'cached playback spends no extra credits');
    assert.equal((await ask(env, 'ts', 'Hi dyondza swin’we.')).status, 200);
    assert.equal(DB.hits.get(monthlyKey()), 20);
    assert.equal((await ask(env, 'ny', 'Ndili bwino.')).status, 404, 'the shared allowance is spent, not doubled per language');
    assert.equal(f.calls.length, 2);
  } finally { forgetDB(DB); f.restore(); }
});

test('a changed Tsonga voice or case uses its own durable audio and provider identity', async () => {
  const f = giggyFetch(), DB = db(), env = { ...giggySettings, DB };
  try {
    assert.equal((await ask(env, 'ts', 'Mi amukelekile.')).status, 200);
    assert.equal((await ask({ ...env, GIGGY_TS_VOICE: 'd34baf2e-3009-531e-94a2-067252fb1f95' }, 'ts', 'Mi amukelekile.')).status, 200);
    assert.equal((await ask(env, 'ts', 'mi amukelekile.')).status, 200);
    assert.equal(f.calls.length, 3);
    assert.equal(new Set(f.calls.map((c) => c.identity)).size, 3);
    assert.equal(DB.cache.size, 3);
    assert.equal(DB.hits.get(monthlyKey()), 30);
  } finally { forgetDB(DB); f.restore(); }
});

test('monthly Giggy allowance admits only affordable generations; zero disables new speech', async () => {
  const f = giggyFetch(), DB = db(), env = { ...giggySettings, DB, GIGGY_TTS_MONTHLY_CREDITS: '10' };
  try {
    assert.equal((await ask({ ...env, GIGGY_TTS_MONTHLY_CREDITS: '0' }, 'ts', 'Ndza khensa swinene.')).status, 404);
    assert.equal(f.calls.length, 0);
    assert.equal(DB.hits.get(monthlyKey()), undefined, 'disabled speech does not even reserve credits');
    const statuses = await Promise.all(['Ndza khensa swinene.', 'Ndza khensa ngopfu.'].map(async (text) => (await ask(env, 'ts', text)).status));
    assert.deepEqual(statuses.sort(), [200, 404]);
    assert.equal(f.calls.length, 1, 'atomic reservations cannot both pass the same ten-credit allowance');
    assert.equal(DB.hits.get(monthlyKey()), 20, 'rejected reservations remain conservative');
    const paidText = f.calls[0].text;
    assert.equal((await ask({ ...env, GIGGY_TTS_MONTHLY_CREDITS: '0' }, 'ts', paidText)).status, 200, 'existing audio still plays without new spending');
    assert.equal(f.calls.length, 1);
  } finally { forgetDB(DB); f.restore(); }
});

test('the default monthly allowance is 2000 credits and uses Fast block rounding', async () => {
  const f = giggyFetch(), DB = db(), env = { ...giggySettings, DB };
  DB.hits.set(monthlyKey(), 1988);
  try {
    // 101 characters require three Fast blocks (12 credits), not a ten-credit word minimum.
    assert.equal((await ask(env, 'ts', 'a '.repeat(50) + 'a')).status, 200);
    assert.equal(DB.hits.get(monthlyKey()), 2000);
    assert.equal((await ask(env, 'ts', 'Swi famba kahle.')).status, 404);
    assert.equal(f.calls.length, 1);
  } finally { forgetDB(DB); f.restore(); }
});

test('a failed Giggy request preserves its reservation and lets the browser use its device voice', async () => {
  const f = giggyFetch(() => new Response('private provider details', { status: 503 }));
  const DB = db(), env = { ...giggySettings, DB, GIGGY_TTS_MONTHLY_CREDITS: '10' };
  try {
    const first = await ask(env, 'ts', 'Hi ta vonana mundzuku.');
    assert.equal(first.status, 404);
    assert.deepEqual(await first.json(), { error: 'none' });
    assert.equal(DB.hits.get(monthlyKey()), 10);
    assert.equal(DB.cache.size, 0, 'a provider failure is not saved as a permanent absence');
    assert.equal((await ask(env, 'ts', 'Hi ta vonana mundzuku.')).status, 404);
    assert.equal(f.calls.length, 1, 'an ambiguous failure cannot refund its budget and replay indefinitely');
  } finally { forgetDB(DB); f.restore(); }
});

test('Tsonga recordings keep precedence and other languages never reach Giggy', async () => {
  const f = giggyFetch(), DB = db(), env = { ...giggySettings, DB };
  const upstream = globalThis.fetch;
  globalThis.fetch = async (url, init) => new URL(url).host === 'en.wiktionary.org'
    ? new Response(JSON.stringify({ parse: { text: PAGE.replaceAll('Danish', 'Tsonga').replace('lang="da"', 'lang="ts"') } })) : upstream(url, init);
  try {
    assert.equal((await ask(env, 'ts', 'xitsonga-native-test')).status, 200);
    assert.equal(f.calls.length, 0, 'a native Wiktionary recording is used first');
    assert.equal(DB.hits.get(monthlyKey()), undefined);
    assert.equal((await ask(env, 'pl', 'Dzień dobry.')).status, 404);
    assert.equal(f.calls.length, 0);
  } finally { forgetDB(DB); f.restore(); }
});

test('the browser bypasses stale Tsonga and Chichewa 404 URLs while keeping their case-sensitive playback identities', async () => {
  const { App } = browser(['public/js/media.js']);
  const calls = [];
  App.ai = { call: async (path) => { calls.push(path); return new Response(null, { status: 404 }); } };
  await App.media.voice('  Avuxeni\n vanghana  ', 'ts');
  await App.media.voice('Avuxeni vanghana', 'ts');
  assert.equal(calls.length, 1, 'normalised spaces refer to the same audio');
  assert.match(calls[0], /&v=2$/);
  await App.media.voice('avuxeni vanghana', 'ts');
  assert.equal(calls.length, 2, 'case is kept in the Tsonga audio identity');
  await App.media.voice(' Moni\n bwenzi ', 'ny');
  await App.media.voice('Moni bwenzi', 'ny');
  assert.equal(calls.length, 3, 'normalised Chichewa spaces refer to the same audio');
  assert.match(calls[2], /&v=2$/);
  await App.media.voice('moni bwenzi', 'ny');
  assert.equal(calls.length, 4, 'Chichewa keeps case too');
  await App.media.voice('Dzień dobry', 'pl');
  assert.equal(calls.length, 5);
  assert.doesNotMatch(calls[4], /&v=/, 'other languages retain their existing URL');
});
