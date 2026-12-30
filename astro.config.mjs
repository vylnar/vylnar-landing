import { defineConfig } from 'astro/config'

import { subscriptionUrl, turnstileOrigin } from './src/lib/subscription-config.ts'

// Cloudflare injects its Web Analytics beacon at the edge; permit only the
// documented script and its versioned path. Proxied sites report to their own
// /cdn-cgi/rum endpoint, already permitted by connect-src 'self'.
// Turnstile remains permitted only in explicitly enabled signup builds.
const cloudflareBeaconSources = [
  'https://static.cloudflareinsights.com/beacon.min.js',
  'https://static.cloudflareinsights.com/beacon.min.js/',
]
const enabled = process.env.PUBLIC_EARLY_ACCESS_ENABLED === 'true'
const origin = new URL(subscriptionUrl(process.env.PUBLIC_EARLY_ACCESS_URL)).origin

export default defineConfig({
  site: 'https://vylnar.app',
  output: 'static', outDir: './build/site',
  // Inline the (small) stylesheet: no render-blocking request, and the sky and font URLs are found with the HTML.
  build: { format: 'directory', assets: '_assets', inlineStylesheets: 'always' },
  devToolbar: { enabled: false },
  // Astro emits a per-page <meta http-equiv="content-security-policy"> with SHA-256 hashes of every inline
  // script and style. Permit only the edge-injected beacon and, on signup
  // builds, the approved Turnstile script/frame origin. No app analytics are
  // enabled by this policy. Header-only directives (frame-ancestors) stay in
  // docker/static/security-headers.conf.
  security: {
    csp: {
      algorithm: 'SHA-256',
      scriptDirective: {
        resources: ["'self'", ...cloudflareBeaconSources, ...(enabled ? [turnstileOrigin] : [])],
      },
      directives: [
        "default-src 'self'",
        enabled ? `connect-src 'self' ${origin}` : "connect-src 'self'",
        ...(enabled ? [`frame-src ${turnstileOrigin}`] : []),
        "img-src 'self' data:",
        "font-src 'self'",
        "worker-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'none'",
      ],
    },
  },
})
