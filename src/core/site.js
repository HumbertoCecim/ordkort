// The address that owns this deployment's API and shared links. Keep upstream's
// default for existing deployments; self-hosts set SITE_URL in their Worker vars.
export const DEFAULT_SITE_URL = 'https://ordkort.com';
export const DEFAULT_SITE_NAME = 'Ordkort';

// Display name only. Storage keys and protocol identifiers stay stable.
export function siteName(env) {
  const name = typeof env?.SITE_NAME === 'string' ? env.SITE_NAME.trim() : '';
  return name || DEFAULT_SITE_NAME;
}

export function siteURL(env) {
  const url = new URL(env?.SITE_URL || DEFAULT_SITE_URL);
  if (!['https:', 'http:'].includes(url.protocol)) throw new Error('SITE_URL must use HTTP or HTTPS');
  return url.origin;
}
