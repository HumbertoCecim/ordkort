// Keep the friendly Pages address on the same live Worker, assets and database.
// Forward the original request, including its method, body, path and query.
// Pages only injects analytics into its own assets, not service-binding responses.
// This is the public beacon identifier from this Pages project's build_config.
const ANALYTICS_TOKEN = 'abea3076deae406c92105bebaf849df9';

export default {
  async fetch(request, env) {
    const response = await env.ORDKORT.fetch(request);
    const url = new URL(request.url);
    if (url.hostname !== 'kumbuka.pages.dev' || url.pathname.startsWith('/embed/')
      || !response.headers.get('content-type')?.includes('text/html')) return response;
    return new HTMLRewriter().on('body', {
      element(body) {
        body.append(`<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token":"${ANALYTICS_TOKEN}"}'></script>`, { html: true });
      },
    }).transform(response);
  },
};
