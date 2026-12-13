import { defineConfig } from 'astro/config'

// The signup API origin the page may call. Same default as src/components/EarlyAccess.astro; the relative
// '/v1/early-access' override is same-origin and already covered by 'self'.
const earlyAccessUrl = process.env.PUBLIC_EARLY_ACCESS_URL || 'https://api.vylnar.app/v1/early-access'
const earlyAccessOrigin = earlyAccessUrl.startsWith('/') ? '' : new URL(earlyAccessUrl).origin

export default defineConfig({
  site: 'https://vylnar.app',
  output: 'static', outDir: './build/site',
  // Inline the (small) stylesheet: no render-blocking request, and the sky and font URLs are found with the HTML.
  build: { format: 'directory', assets: '_assets', inlineStylesheets: 'always' },
  devToolbar: { enabled: false },
  // Astro emits a per-page <meta http-equiv="content-security-policy"> with SHA-256 hashes of every inline
  // script and style. Third-party scripts (analytics loaders included) are not allowed, so nothing outside
  // this origin can run without a reviewed change here. Header-only directives (frame-ancestors) stay in
  // docker/static/security-headers.conf.
  security: {
    csp: {
      algorithm: 'SHA-256',
      directives: [
        "default-src 'self'",
        `connect-src 'self' ${earlyAccessOrigin}`.trim(),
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
