// Network fakes only: these tests never create or pay for speech generations.
import test from 'node:test';
import assert from 'node:assert/strict';
import { giggyVoice, giggyVoiceId } from '../src/sources/giggy.js';

const env = { GIGGY_API_KEY: 'SECRET_KEY', GIGGY_TS_VOICE: '69acb5b7-7266-5090-beb3-97598aea77d7' };
const MP3 = new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0, 1, 2, 3]);
const audio = () => new Response(MP3, { headers: { 'Content-Type': 'audio/mpeg' } });
async function fake(fetcher, run) {
  const original = globalThis.fetch;
  globalThis.fetch = fetcher;
  try { return await run(); } finally { globalThis.fetch = original; }
}

test('Giggy is inactive without both explicit settings, for other languages, or invalid text', async () => {
  await fake(() => { throw new Error('must not call a provider'); }, async () => {
    for (const settings of [{}, { GIGGY_API_KEY: 'key' }, { GIGGY_TS_VOICE: 'voice' }, { ...env, GIGGY_API_KEY: ' ' }]) {
      assert.equal(await giggyVoice(settings, 'ts', 'Avuxeni'), null);
    }
    for (const lang of ['pl', 'tn', 'ts-ZA', 'en', '']) assert.equal(await giggyVoice(env, lang, 'Avuxeni'), null);
    for (const text of ['', '   ', null, {}, 'a'.repeat(201)]) assert.equal(await giggyVoice(env, 'ts', text), null);
  });
});

test('one bounded Fast MP3 request goes only to the fixed origin and yields audio metadata', async () => {
  const calls = [];
  await fake(async (url, init) => { calls.push({ url, init }); return audio(); }, async () => {
    const out = await giggyVoice(env, 'ts', ' Avuxeni\n  vanghana. ');
    assert.deepEqual(out, { bytes: MP3, type: 'audio/mpeg', by: 'Giggy (Tsonga)', made: true });
    assert.equal(calls.length, 1);
    const { url, init } = calls[0];
    assert.equal(url, 'https://api.giggy.ai/v1/text-to-speech');
    assert.equal(init.method, 'POST');
    assert.equal(init.redirect, 'manual', 'the credential must not be forwarded to a redirect');
    assert.equal(init.headers['xi-api-key'], 'SECRET_KEY');
    assert.equal(init.headers['Content-Type'], 'application/json');
    assert.match(init.headers['Idempotency-Key'], /^ordkort-ts-v1:[a-f0-9]{64}$/);
    assert.equal(init.headers['Idempotency-Key'], 'ordkort-ts-v1:9fdcf83f71db1330bb8da6d490d6471cb89a751075517bb7770e3c15c686923b', 'existing Tsonga generation identities must not change');
    assert.ok(!init.headers['Idempotency-Key'].includes('Avuxeni'));
    assert.deepEqual(JSON.parse(init.body), {
      text: 'Avuxeni vanghana.', voice_id: env.GIGGY_TS_VOICE,
      model_id: 'giggyspeech', mode: 'fast', output_format: 'mp3_24000_160',
    });
  });
});

test('Chichewa requires its own explicit voice and never borrows the configured Tsonga voice', async () => {
  const calls = [], settings = { ...env, GIGGY_NY_VOICE: 'a3c7f0b9-752e-4d98-b061-5e347a6cf290' };
  await fake(async (_, init) => { calls.push(init); return audio(); }, async () => {
    assert.equal(giggyVoiceId(env, 'ny'), '');
    assert.equal(await giggyVoice(env, 'ny', 'Moni'), null);
    assert.equal(await giggyVoice({ ...settings, GIGGY_NY_VOICE: ' ' }, 'ny', 'Moni'), null);
    assert.equal(giggyVoiceId({ GIGGY_NY_VOICE: settings.GIGGY_NY_VOICE }, 'ny'), '', 'a voice alone cannot enable paid calls');
    assert.equal(calls.length, 0);
    const out = await giggyVoice(settings, 'ny', ' Moni\n bwenzi. ');
    assert.deepEqual(out, { bytes: MP3, type: 'audio/mpeg', by: 'Giggy (Chichewa/Nyanja)', made: true });
    assert.equal(JSON.parse(calls[0].body).voice_id, settings.GIGGY_NY_VOICE);
    assert.notEqual(JSON.parse(calls[0].body).voice_id, env.GIGGY_TS_VOICE);
    assert.match(calls[0].headers['Idempotency-Key'], /^ordkort-ny-v1:[a-f0-9]{64}$/);
  });
});

test('identical canonical requests keep one identity; case and voice changes get different identities', async () => {
  const identities = [];
  await fake(async (_, init) => { identities.push(init.headers['Idempotency-Key']); return audio(); }, async () => {
    await giggyVoice(env, 'ts', ' Avuxeni\n vanghana ');
    await giggyVoice(env, 'ts', 'Avuxeni vanghana');
    await giggyVoice(env, 'ts', 'avuxeni vanghana');
    await giggyVoice({ ...env, GIGGY_TS_VOICE: 'another-voice' }, 'ts', 'Avuxeni vanghana');
    assert.equal(identities[0], identities[1]);
    assert.notEqual(identities[0], identities[2]);
    assert.notEqual(identities[0], identities[3]);
  });
});

test('HTTP failures, redirects, JSON and empty bodies never become audio and are not retried or logged', async () => {
  let calls = 0;
  const logs = [], log = console.log, error = console.error;
  console.log = (...args) => logs.push(args);
  console.error = (...args) => logs.push(args);
  try {
    for (const make of [
      () => new Response('SECRET_PROVIDER_ERROR', { status: 402, headers: { 'Content-Type': 'application/json' } }),
      () => new Response(null, { status: 302, headers: { Location: 'https://other.test/audio' } }),
      () => new Response('{}', { headers: { 'Content-Type': 'application/json' } }),
      () => new Response(null, { headers: { 'Content-Type': 'audio/mpeg' } }),
      () => { throw new Error('SECRET_KEY network error'); },
    ]) await fake(async () => { calls++; return make(); }, async () => assert.equal(await giggyVoice(env, 'ts', 'Avuxeni'), null));
    assert.equal(calls, 5, 'one call for each operation, no automatic replay');
    assert.deepEqual(logs, [], 'provider errors, credentials and text never enter logs');
  } finally { console.log = log; console.error = error; }
});

test('deadline aborts a stalled fetch without retry, even when fetch does not honour abort', async () => {
  let signal, calls = 0;
  await fake(async (_, init) => { calls++; signal = init.signal; return new Promise(() => {}); }, async () => {
    assert.equal(await giggyVoice({ ...env, GIGGY_TIMEOUT_MS: '20' }, 'ts', 'Avuxeni'), null);
    assert.equal(calls, 1);
    assert.equal(signal.aborted, true);
  });
});

test('the same deadline also covers a response body that never finishes', async () => {
  let signal, calls = 0;
  await fake(async (_, init) => {
    calls++; signal = init.signal;
    return new Response(new ReadableStream({ start(c) { c.enqueue(MP3); } }), { headers: { 'Content-Type': 'audio/mpeg' } });
  }, async () => {
    assert.equal(await giggyVoice({ ...env, GIGGY_TIMEOUT_MS: '20' }, 'ts', 'Avuxeni'), null);
    assert.equal(calls, 1);
    assert.equal(signal.aborted, true);
  });
});

test('oversized audio is stopped while streaming, or before reading an oversized declared body', async () => {
  let pulled = 0, cancelled = false;
  const huge = new ReadableStream({
    pull(c) { pulled++; c.enqueue(new Uint8Array(64 * 1024)); },
    cancel() { cancelled = true; },
  });
  await fake(async () => new Response(huge, { headers: { 'Content-Type': 'audio/mpeg' } }), async () => {
    assert.equal(await giggyVoice(env, 'ts', 'Avuxeni'), null);
    assert.equal(cancelled, true);
    assert.ok(pulled <= 18, 'no more than the bounded audio is buffered');
  });
  let declaredCancelled = false;
  const declared = new ReadableStream({ cancel() { declaredCancelled = true; } });
  await fake(async () => new Response(declared, { headers: { 'Content-Type': 'audio/mpeg', 'Content-Length': String(1024 * 1024 + 1) } }), async () => {
    assert.equal(await giggyVoice(env, 'ts', 'Avuxeni'), null);
    assert.equal(declaredCancelled, true);
  });
});
