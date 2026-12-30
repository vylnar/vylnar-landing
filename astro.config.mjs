import { defineConfig } from 'astro/config'

import { subscriptionUrl, turnstileOrigin } from './src/lib/subscription-config.ts'

// Turnstile is permitted only in the explicitly enabled signup build. Static
// Coming Soon builds retain their existing same-origin script policy.
const enabled = process.env.PUBLIC_EARLY_ACCESS_ENABLED === 'true'
const origin = new URL(subscriptionUrl(process.env.PUBLIC_EARLY_ACCESS_URL)).origin

export default defineConfig({
  site: 'https://vylnar.app',
  output: 'static', outDir: './build/site',
  // Inline the (small) stylesheet: no render-blocking request, and the sky and font URLs are found with the HTML.
  build: { format: 'directory', assets: '_assets', inlineStylesheets: 'always' },
  devToolbar: { enabled: false },
  // Astro emits a per-page <meta http-equiv="content-security-policy"> with SHA-256 hashes of every inline
  // script and style. Only the approved Turnstile script/frame origin is allowed, and only in signup builds. Analytics remains blocked. Header-only directives (frame-ancestors) stay in
  // docker/static/security-headers.conf.
  security: {
    csp: {
      algorithm: 'SHA-256',
      ...(enabled ? { scriptDirective: { resources: ["'self'", turnstileOrigin] } } : {}),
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
