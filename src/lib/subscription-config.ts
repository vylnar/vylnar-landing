export const subscriptionEndpoint = 'https://subscriptions.pyrlyn.dev/v1/subscriptions'
export const sourceDomain = 'vylnar.app'
export const turnstileOrigin = 'https://challenges.cloudflare.com'
export const turnstileSitekey = '0x4AAAAAAHJRp_og2UDlrf3v'
export const turnstileAction = 'subscribe'

// The production API is fixed, not a user-supplied URL. Loopback is allowed solely
// for isolated fixtures; no arbitrary origin can be baked into a production form.
export function subscriptionUrl(override?: string): string {
  if (!override || override === subscriptionEndpoint) return subscriptionEndpoint
  const url = new URL(override)
  if (url.protocol === 'http:' && url.hostname === '127.0.0.1' &&
      url.pathname === '/v1/subscriptions' && url.href === url.origin + url.pathname) return url.href
  throw Error('Invalid registration endpoint')
}
