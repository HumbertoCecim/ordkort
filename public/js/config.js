/* Ordkort — browser-side configuration.
   There is no AI key here: requests go to /api on this same site, and the key lives only on the server. */
window.App = window.App || {};
App.views = App.views || {};
// the site inside its own look preview (Settings → Appearance → on a phone): it shows, and changes nothing
App.framed = (() => { try { return window.self !== window.top; } catch { return true; } })();

App.config = {
  storageKey: 'ordkort.v1',      // cards, progress, settings
  cacheKey: 'ordkort.cache.v1',  // saved AI answers (safe to clear)
  syncKey: 'ordkort.sync.v1',    // sync secret — stays on this device, never goes into backups
  cacheLimit: 300,
  uiVersion: 9,                // bump when UI strings change, so machine-translated UIs are rebuilt
  featuredLanguages: ['ny', 'ts'], // shown first; the full language catalog remains available
  preferredNativeLanguages: ['pt', 'en', 'es'], // first choices for the language the learner already knows
  repoUrl: 'https://github.com/HumbertoCecim/ordkort', // source for this self-host, including its deployment changes
  mail: 'hei@ordkort.com', // questions and help: Email Routing hands the letters to the Worker (src/mail.js)
  mails: ['hei@ordkort.com', 'post@ordkort.com', 'help@ordkort.com', 'support@ordkort.com'], // every address, named on the About page so nobody mistakes a real one for a fake
  site: 'https://ordkort.com',
  // the same Worker at its workers.dev address: the site's pages ask there when a network blocks ordkort.com (js/ai.js)
  spareApi: 'https://ordkort.monkeyminiversion.workers.dev',
};

// A self-host owns its cards, shared links and API. Never send its fallback
// requests to the upstream deployment when the local API cannot be reached.
const origin = globalThis.location?.origin;
if (origin && !['https://ordkort.com', 'https://www.ordkort.com', 'https://ordkort.monkeyminiversion.workers.dev'].includes(origin)) {
  App.config.site = origin;
  App.config.spareApi = '';
}
