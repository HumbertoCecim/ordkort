# Kumbuka Pages address

`kumbuka.pages.dev` forwards requests to the existing `ordkort` Worker and D1 database through the `ORDKORT` service binding.

## Web Analytics

Enabled on 2026-11-30 in Cloudflare → Workers & Pages → kumbuka → Metrics → Web Analytics. Reports are in Cloudflare → Web Analytics → kumbuka.pages.dev.

Pages' automatic analytics injection only applies to its own assets. This project serves HTML through a service binding, so `public/_worker.js` adds the official beacon to HTML responses on `kumbuka.pages.dev`. It excludes `/embed/` and does not change API or MCP responses. This wrapper is the only beacon installation point: do not also add one to the app HTML. The beacon identifier is public, not an API credential; its source is the Pages project's `build_config.web_analytics_token`.

The app's `public/_headers` allows the official script and collection endpoint in CSP. The privacy notice explains aggregate visits and performance metrics without cookies or transmission of cards/progress. Analytics does not identify visitors, and may miss visits while offline or blocked. Existing browser translation caches refresh through `uiVersion`.

Deploy from the repository root with the installed, pinned CLI:

```sh
node node_modules/wrangler/bin/wrangler.js --cwd deploy/pages pages deploy --branch main --project-name kumbuka
```

For a backend app deployment, preserve the live Worker variables and secrets, including AI and voice limits. To disable analytics, disable it in Cloudflare and remove the wrapper's beacon injection, then redeploy Pages. CSP and privacy text can then be reconciled with that state.
