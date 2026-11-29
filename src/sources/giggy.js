/* Optional Tsonga speech. Credentials stay on this fixed API origin; no retry can
   create a second charged generation after an ambiguous timeout. */
import { readBytes, sha256 } from '../core/util.js';

const ENDPOINT = 'https://api.giggy.ai/v1/text-to-speech';
const MAX_BYTES = 1024 * 1024;
const MODEL = 'giggyspeech', MODE = 'fast', FORMAT = 'mp3_24000_160';

export async function giggyVoice(env, lang, text) {
  const key = typeof env.GIGGY_API_KEY === 'string' ? env.GIGGY_API_KEY.trim() : '';
  const voice = typeof env.GIGGY_TS_VOICE === 'string' ? env.GIGGY_TS_VOICE.trim() : '';
  if (lang !== 'ts' || !key || !voice || typeof text !== 'string') return null;
  // Keep case: it can affect pronunciation. Canonicalise only Unicode and spaces,
  // using precisely the same text for the request and its idempotency identity.
  text = text.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!text || text.length > 200) return null;

  const ctrl = new AbortController();
  const timeout = Math.min(12000, Number(env.GIGGY_TIMEOUT_MS) > 0 ? Number(env.GIGGY_TIMEOUT_MS) : 12000);
  let timer;
  const deadline = new Promise((resolve) => {
    timer = setTimeout(() => { ctrl.abort(); resolve(null); }, timeout);
  });
  const run = async () => {
    const identity = await sha256(JSON.stringify([lang, voice, MODEL, MODE, FORMAT, text]));
    if (ctrl.signal.aborted) return null;
    const res = await fetch(ENDPOINT, {
      method: 'POST', redirect: 'manual', signal: ctrl.signal,
      headers: {
        'Content-Type': 'application/json', 'xi-api-key': key,
        'Idempotency-Key': `ordkort-ts-v1:${identity}`,
      },
      body: JSON.stringify({ text, voice_id: voice, model_id: MODEL, mode: MODE, output_format: FORMAT }),
    });
    const type = (res.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
    if (res.status !== 200 || res.redirected || type !== 'audio/mpeg'
      || Number(res.headers.get('Content-Length')) > MAX_BYTES) {
      res.body?.cancel().catch(() => {});
      return null;
    }
    const bytes = await readBytes(res.body, MAX_BYTES);
    if (ctrl.signal.aborted || !bytes.length) return null;
    return { bytes, type: 'audio/mpeg', by: 'Giggy (Tsonga)', made: true };
  };
  try { return await Promise.race([run().catch(() => null), deadline]); }
  finally { clearTimeout(timer); }
}
