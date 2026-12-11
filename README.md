# Vylnar Aurora

Standalone static Astro landing with a separate searchable Docs catalog.
Light and dark use the supplied D artwork in src/assets/ (lossless PNG sources, never shipped; see Performance). The workspace, app tiles
and feature thumbnails are illustrative HTML and SVG. They do not control a Mac.
The pre-release page contains no active downloads, price or release date.

## Collection switch

Builds default to Coming Soon with Docs and no signup form. Only the exact
build-time value `PUBLIC_EARLY_ACCESS_ENABLED=true` enables registration.
Setting a URL alone never enables it. For the opt-in image pass
`--build-arg PUBLIC_EARLY_ACCESS_ENABLED=true`. Keep the default artifact for
rollback. Close the edge route first, then serve the default artifact and
purge caches. A static build switch cannot disable previously loaded clients.
Tests exercise a separate opt-in preview in build/signup-preview and leave
build/site unchanged. Run CI with the switch unset.

## Local checks

From landings/vylnar, install the pinned Node and pnpm with mise install.
Run mise run dev for development or mise run ci to install from the lockfile,
type-check, build and test. Chrome is required for browser tests. The tests
start a temporary loopback preview, intercept signup with synthetic data,
exercise keyboard and retry behavior and check navigation. They save desktop
and mobile screenshots in build/screenshots and run axe on 1511 and 390 px
in both themes. Use mise run preview for manual review on port 4321.

## Performance

Everything is decided at build time; the page is identical to the unoptimized one (mean pixel difference 0.2 of 255).

- The sky artwork is encoded to AVIF and WebP by Astro's image service (src/sky.ts, quality 80) and referenced
  through CSS `image-set()`. The hero sky and the Design-section sample tiles use separate files (full size and a
  640 px crop). The sources in src/assets/ are not copied to build/site, so no raster PNG ships.
- Every file in `_assets/` has a content hash in its name. The CSS is inlined into each page
  (`build.inlineStylesheets: 'always'`), so there is no render-blocking stylesheet. All 7 Inter subsets declare
  `font-display: swap`, the Latin one is preloaded, and nothing is loaded from a third-party origin.
- `scripts/precompress.mjs` (part of `pnpm run build`) writes a `.gz` sibling for each HTML, CSS, JS and SVG file.
- docker/static/default.conf serves those with `gzip_static`, keeps `open_file_cache`, and sets
  `Cache-Control: public, max-age=31536000, immutable` for `/_assets/`, one day for other static files and
  `no-cache` (ETag revalidation) for HTML. Brotli is applied by Cloudflare: the base image has no brotli module.
- tests/performance.test.mjs fails the build when a raster image appears, an image or font exceeds its budget, a
  stylesheet blocks rendering, a third-party origin is referenced or a `.gz` sibling is missing or wrong.

To change the artwork, replace the PNG in src/assets/ and rebuild.

## Early access

With signup enabled, the hero and footer links scroll to the form and focus the email field.
For local integration, build with PUBLIC_EARLY_ACCESS_ENABLED=true and
PUBLIC_EARLY_ACCESS_URL=http://127.0.0.1:8788/v1/early-access and preview
at http://127.0.0.1:4321. Use an isolated test endpoint that allows this
origin and synthetic addresses under example.test only.

The form never submits natively: it has no `method` (so a native submit would be
a GET, and the inputs have no `name`), the submit button is disabled until the
client script enables it, and a `<noscript>` note asks to enable JavaScript. The
script calls `preventDefault()` and sends one `fetch` POST with
`Content-Type: application/json`, `mode: 'cors'` and `credentials: 'omit'`:

```json
{"email":"you@example.com","consent":true,"consent_version":"early-access-v1","website":""}
```

These are the field names of the `vylnar-api early-access` handler
(`internal/earlyaccess/signup.go`). `website` is the honeypot and must be empty.
The endpoint is `action` and `data-url` on the form. It defaults to
`https://api.vylnar.app/v1/early-access` and is configurable at build time with
`PUBLIC_EARLY_ACCESS_URL` (Docker build argument of the same name): an absolute
HTTPS URL with the exact path `/v1/early-access`, or `http://127.0.0.1` for local
integration. The isolated direct TLS profile in pyrlyn/infra#170 also supports
an explicit `/v1/early-access` override. The shared production proxy rejects
this relative path. Never put secrets in this value.

Only 202 confirms receipt, including duplicates. The status line (`role="status"`)
shows friendly messages for 400 (check email and consent), 403 (request not
accepted from this page), 415 (unexpected format), 429 (too many requests) and
503 ("Early access is not open yet", collection disabled on the API). While
sending, the inputs and the button are disabled.

Deploying the form needs the Vylnar API deployed at api.vylnar.app first and the
privacy, retention and deletion policies approved (vylnar-api
`docs/early-access.md`). The release guard in pyrlyn/infra#173 requires every
enabled form to target `https://api.vylnar.app/v1/early-access` through `action`
and `data-url`, and blocks the landing until the API responds. In a full release
the API is deployed before the landing.

## Analytics

Google Analytics 4 and PostHog, the same two tools and the same deferred bootstrap as
landings/pyrlyn and landings/mailune (`src/lib/config.ts`, `src/lib/head-scripts.ts`,
injected by `src/Layout.astro`). The libraries load after window load + idle.

Vylnar uses its **own** GA4 property and its **own** PostHog project. There is no built-in
fallback: with no IDs at build time, no analytics script is rendered. The IDs of the other
landings (GA4 `G-61CRNDXXYK`, the shared PostHog key) are never used here, and
`tests/analytics.test.mjs` asserts that the built site does not contain them.

| var | purpose |
|-|-|
| `GA_MEASUREMENT_ID` | Vylnar GA4 measurement ID. The Vylnar GA4 property (web stream `https://vylnar.app`) is `G-PEKYP8FNEL`. Empty or `off`: GA4 off |
| `POSTHOG_KEY` | Vylnar PostHog project key (`phc_...`). Pending: the PostHog organization allows one project, which is the existing Pyrlyn project, so no Vylnar project exists yet. Empty or `off`: PostHog off |
| `POSTHOG_HOST` | PostHog API host (default `https://eu.i.posthog.com`) |
| `PERF_DEFER_ANALYTICS` | `0` loads analytics immediately (default: after load + idle) |

The same names are Docker build arguments of the `Dockerfile` build stage.

Privacy: PostHog is initialised with `mask_all_text`, `mask_all_element_attributes`,
`capture_pageview: true` and `disable_session_recording: true`, so autocapture does not
collect element text or attributes and no session replay runs. The bootstrap does not patch
`fetch`, so the early access JSON request is not observed by analytics. No form values are
sent to GA4 or PostHog by this code.

Consent: like landings/pyrlyn and landings/mailune, this site has no cookie consent banner.
Whether Vylnar needs one before analytics is enabled is an open question.

## Packaging and future deployment

Run mise run build to produce build/site. The output is served at the
domain root. Both image builds are local and do not publish artifacts.
Both images use nginxinc/nginx-unprivileged:1.30.6-alpine pinned by digest
(the build stage is node:26.12.1-alpine, also pinned). They run as uid 101 on
port 8080, have a HEALTHCHECK on GET /healthz and send the headers in
docker/static/security-headers.conf on every response.

```sh
docker build -t vylnar-preview .
docker build -f docker/static/Dockerfile --build-context conf=docker/static -t vylnar-static build/site
docker run --rm --read-only --tmpfs /tmp --cap-drop ALL -p 127.0.0.1:8080:8080 vylnar-preview
```

Only after rollout approval, serve over HTTPS and route the exact signup
path to the separately approved backend before the static origin. For
a separate API origin, set PUBLIC_EARLY_ACCESS_URL to its full HTTPS endpoint
at build time (Docker build argument of the same name). Never put secrets in
this value. Verify CORS, proxy IP handling, body logging restrictions,
rate limits, retention and consent text before collection. Roll back by
disabling the route and reverting the static artifact. No deployment workflow
or email service is included.
