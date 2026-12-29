# Vylnar landing

Standalone static Astro site: the landing (`/`), the product roadmap (`/roadmap/`) and a searchable Docs catalog (`/docs/`).
The landing implements the "Landing v2" Figma design in light and dark; `docs/design/landing-v2.md` lists the frames, how
they map to the code and where the page differs from them. The artwork and product studies are illustrative. They do not
control a Mac. The roadmap describes 131 feature-benefit entries across 25 concepts as planned or research, not released.
Basic is free forever; optional paid Pro pricing will be announced when confirmed.

- `src/tokens.css`: colors, type and sizes of both themes. `src/site.css`: shared page chrome and controls.
  `src/landing.css` and `src/roadmap.css`: one page each.
- `src/components/`: the reusable parts (panel, module card, section heading, core diagram, workspace scene, verification
  dialog and so on). `src/icons.ts` holds the icon paths of the design.

The pre-release page contains no active downloads, price or release date.
macOS is planned first, with Windows and Linux coming soon. Visitors can
register interest in one or more versions.

## Collection switch

Builds default to Coming Soon with Docs and no signup form. Only the exact
build-time value `PUBLIC_EARLY_ACCESS_ENABLED=true` enables registration
(src/lib/early-access.ts). Setting a URL alone never enables it. For the opt-in
image pass `--build-arg PUBLIC_EARLY_ACCESS_ENABLED=true`. Keep the default
artifact for rollback. Close the edge route first, then serve the default
artifact and purge caches. A static build switch cannot disable previously
loaded clients. `pnpm run test` first builds the opt-in preview into
build/signup-preview (`pnpm run build:signup-preview`) and runs the form, roadmap
and signup tests against it; build/site stays the default artifact, and a
browser test checks that it has no registration. Run CI with the switch unset.

## Local checks

From the repository root, install the pinned Node and pnpm with mise install.
Run mise run dev for development or mise run ci to install from the lockfile,
type-check, build and test. Chrome is required for browser tests. The tests
start a temporary loopback preview, intercept signup with synthetic data,
exercise keyboard and retry behavior and check navigation. They save desktop
and mobile screenshots in build/screenshots and run axe on 1511 and 390 px
in both themes, on the open verification dialog as well. Use mise run preview for manual review on port 4321.

## Early access

With the switch on, the panel under the hero (src/components/EarlyAccess.astro) holds the single early access form.
The header CTA focuses its email field, and scrolls only when the field is outside the viewport. Links on other pages lead
to the same form.

A valid form opens the "Verify you’re human" dialog (src/components/VerifyDialog.astro). Continue is enabled only when both
"I am human" and the consent to store the email and platforms are checked. Cancel, Close and Escape send nothing and keep the
entered values. "I am human" is asked again for every attempt. No request of any kind, the proof-of-work challenge included,
is made before Continue. The checkbox is a confirmation step; the actual spam protection is the proof of work below.

The form never submits natively: it has no `method` (so a native submit would be
a GET, and the inputs have no `name`), the submit button is disabled until the
client script enables it, and a `<noscript>` note asks to enable JavaScript. After
the verification the script solves a proof-of-work challenge (below) and sends one `fetch` POST with
`Content-Type: application/json`, `mode: 'cors'` and `credentials: 'omit'`:

```json
{"email":"you@example.com","consent":true,"consent_version":"early-access-v2","website":"","platforms":["macos","windows","linux"],
 "pow":{"algorithm":"SHA-256","challenge":"<hex>","number":12345,"salt":"<hex>?expires=<unix>","signature":"<hex>"}}
```

These are the field names of the `vylnar-api early-access` handler
(`internal/earlyaccess/signup.go`). `website` is the honeypot and must be empty.
Consent v2 covers the email address and chosen platform interests. The form sends
an explicit array of 1–3 distinct lowercase values from `macos`, `windows`,
and `linux`; macOS is initially selected, and the visitor can deselect it or
choose multiple versions. Legacy v1 requests omit `platforms` and default to
macOS; do not send v2 before the backend platform-interest migration and
contract are deployed.

Platform availability is independent (`src/lib/platforms.ts`). All versions
remain Coming Soon in the committed configuration. After an independently
approved macOS release, set only macOS to `released`: macOS stays visible as a
status card but is no longer a waitlist selection; Windows and Linux remain
available independently. Neither is preselected when macOS is no longer
eligible. This is not a download/release publication mechanism. If all versions
become released, the build fails until a new CTA and rollout policy are approved.

The original editable section handoff is in `docs/design/platform-waitlist/`.
The canonical roadmap copy and its source crosswalk are in `src/data/landing-r2-content.json`; `docs/design/landing-r2.md`
describes the previous landing it came from.
The post-macOS-release variant is a design reference only, not current release
availability.

The endpoint is `action` and `data-url` on the form. It defaults to
`https://api.vylnar.app/v1/early-access` and is configurable at build time with
`PUBLIC_EARLY_ACCESS_URL` (Docker build argument of the same name): an absolute
HTTPS URL with the exact path `/v1/early-access`, or `http://127.0.0.1` for local
integration. The isolated direct TLS profile in pyrlyn/infra#170 also supports
an explicit relative `/v1/early-access` override. The shared production proxy
rejects this relative path. Never put secrets in this value.

For local integration, build with PUBLIC_EARLY_ACCESS_ENABLED=true and
PUBLIC_EARLY_ACCESS_URL=http://127.0.0.1:8788/v1/early-access and preview
at http://127.0.0.1:4321. Use an isolated test endpoint that allows this
origin and synthetic addresses under example.test only.

### Spam protection

The API accepts a signup only with a solved, fresh, unused proof-of-work challenge (vylnar-api
`docs/early-access.md`, "Spam protection"). After the verification dialog the form:

1. `GET <endpoint>/challenge` (CORS, no cookies). A `503` here means collection is off, and the form says so without
   posting anything.
2. Solves it in a same-origin Web Worker (`src/lib/pow.worker.ts`; `src/lib/pow.ts` is the solver):
   find `n` in `0..maxnumber` with `SHA-256(salt + n) == challenge`. Roughly a second at most. If workers are
   unavailable it falls back to the main thread in batches. No third-party script or request, no cookies.
3. POSTs the answer as `pow`. On `403` with `pow_expired` or `pow_replayed` it fetches a fresh challenge and
   retries once.

Only 202 confirms receipt, including duplicates. The status line (`role="status"`)
shows friendly messages for 400 (check email, platforms and consent), 403 (request not
accepted from this page, or a failed or expired security check), 413 (request too large), 415 (unexpected format),
429 (too many requests) and 503 (temporarily unavailable; the API uses it for
storage failures). Network and timeout errors cannot confirm receipt and preserve
the input for retry; a 202 resets it. A rejected CORS request may not expose an
HTTP status to the browser. While sending, the inputs and button are disabled.

Deploying the new form needs the compatible v2 Vylnar API and its
platform-interest migration deployed at api.vylnar.app first, with the privacy,
retention and deletion policies approved (vylnar-api
`docs/early-access.md`). The release guard in pyrlyn/infra#173 requires every
enabled form to target `https://api.vylnar.app/v1/early-access` through `action`
and `data-url`, and blocks the landing until the API responds. In a full release
the API is deployed before the landing.

## Performance

Everything is decided at build time.

- The landing artwork is encoded to AVIF and WebP by Astro's image service (src/art.ts) and referenced
  through CSS `image-set()` variables in one inline `<style>`, whose hash Layout.astro adds to the page CSP. The variables
  are scoped to the theme, so only the visible appearance is downloaded. The sources in src/assets/landing/ are not copied
  to build/site; the only PNGs shipped are the fixed favicons.
- Every file in `_assets/` has a content hash in its name. The CSS is inlined into each page
  (`build.inlineStylesheets: 'always'`), so there is no render-blocking stylesheet. All Reddit Sans subsets declare
  `font-display: swap`, the Latin one is preloaded, and nothing is loaded from a third-party origin.
- `scripts/precompress.mjs` (part of `pnpm run build`) writes a `.gz` sibling for each compressible file.
- docker/static/default.conf serves those with `gzip_static`, keeps `open_file_cache`, and sets
  `Cache-Control: public, max-age=31536000, immutable` for `/_assets/`, one day for other static files and
  `no-cache` (ETag revalidation) for HTML. Brotli is applied by Cloudflare: the base image has no brotli module.
- tests/performance.test.mjs fails the build when an unexpected raster image appears, an image, font or page
  exceeds its budget, a stylesheet blocks rendering, a third-party resource is loaded or a `.gz` sibling is
  missing or wrong.

To change the artwork, replace the layer in src/assets/landing/ and rebuild.

## Analytics (off)

The existing GA4/PostHog configuration and deferred bootstrap are retained as
unconnected source for a future separately approved feature. The layout does
**not** render analytics scripts, even if build-time IDs are configured. The
Docker CI build explicitly passes `GA_MEASUREMENT_ID=off`; PostHog remains empty.
The waitlist email-consent checkbox is not analytics consent.

Before enabling analytics, approve separate privacy terms and an explicit consent
and revocation flow; verify no tracking requests/cookies before analytics opt-in
and no email/form contents sent to analytics. Keep analytics off until that work
and its tests are approved. Vylnar has its own GA4 property and must use its own
PostHog project; never fall back to another landing's IDs. The dormant config
accepts public IDs only (never secrets). Tests verify builds with and without IDs
contain no analytics bootstrap.

## Search metadata and brand assets

The configured canonical origin is `https://vylnar.app`; every page has an
absolute canonical URL and matching Open Graph title, description and URL. The
static `sitemap.xml` is generated from the actual guide catalog and is linked by
`robots.txt`; these apply when the separately approved coming-soon site is served
at its intended origin. No social preview image has been invented: a branded
share card requires its own approved asset.

The six favicon files in `public/` are the exact approved full-color Glass Ribbon
assets from the reviewed favicon archive (AppIcon source `ade9d7a95f4d32e5a40e9f8ac0d14d340b43c260`).
Their PNG sizes, ICO entries and SVG byte hashes are tested. No icon geometry,
background, gradient or corner mask was altered.

Navigation is usable without JavaScript on mobile; only interactive theme/menu
controls wait for their script. Docs search announces its live result count and
leaves all guides available without JavaScript. The skip link targets focusable
main content.

## Packaging and future deployment

Run mise run build to produce build/site. The output is served at the
domain root. Both image builds are local; CI builds the image but publishes it to no registry (see CI).
Both images use nginxinc/nginx-unprivileged:1.30.6-alpine pinned by digest
(the build stage is node:26.12.1-alpine, also pinned). They run as uid 101 on
port 8080, have a HEALTHCHECK on GET /healthz and send the headers in
docker/static/security-headers.conf on every response.

Every page also carries a Content Security Policy as a `<meta http-equiv>` tag that Astro generates at
build time (`security.csp` in astro.config.mjs): `default-src 'self'`, scripts only from this origin or
by SHA-256 hash of Astro's own inline scripts, `connect-src` limited to this origin and the early access
API origin. Third-party scripts, analytics loaders included, cannot run without a reviewed change to that
policy. Do not add `is:inline` scripts with a body (Astro does not hash them); put such code in `public/`
as a same-origin file, like `public/theme.js`. tests/csp.test.mjs checks the policy and that every
inline script is hashed, and the browser test fails on any CSP violation.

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

## Provenance

This repository was split out of `landings/vylnar/` in [pyrlyn/landings](https://github.com/pyrlyn/landings) on
2026-12-10 with `git filter-repo --subdirectory-filter`, so the history of that directory is kept. On 2026-12-12 the
two later commits made there (pyrlyn/landings#35, the collection switch, and #37, the performance pass) were merged in
the same way and `landings/vylnar/` was removed from pyrlyn/landings. References above to
`landings/pyrlyn` and `landings/mailune` name the sibling landings that stay in pyrlyn/landings.

## CI

The workflows in `.github/workflows/` are generated from the CUE package in `ci/cue/` (never edit the YAML by hand).
mise installs the tools from `mise.toml`.

```sh
mise install        # node, pnpm, cue
mise run ci:gen     # vet ci/cue and rewrite the workflows
mise run ci:check   # regenerate and fail when a workflow differs from the committed file
```

| Workflow | Runs on | What it does |
| --- | --- | --- |
| `test.yml` | push to `main`, pull requests, manual, `/ci` | `config / cue` (generated workflows match `ci/cue`) and `typecheck`, then `test` (`mise run ci`: type-check, build, browser and axe tests), then `docker-build.yml` (not on push) |
| `ci-command.yml` | comment on a pull request | Starts `test.yml` for a `/ci`, `run ci` or `запусти ci` comment |
| `docker-build.yml` | push to `main`, `test.yml`, manual | Builds `vylnar-landing:<sha12>` with the production build arguments, checks it, builds the static image. On push to `main` and manual runs it uploads `vylnar-landing-<sha12>-amd64.tar.gz` (a `docker save` archive) as the `vylnar-landing-image` artifact for the infra deploy |

A failed job stops the rest. A pull request starts CI once, when it is opened, reopened or marked ready for review;
drafts and later pushes start nothing. After that, someone with write access comments `/ci` to run it for the last commit.

Production build arguments (public, never secrets): `GA_MEASUREMENT_ID=off`, empty `POSTHOG_KEY`,
`PUBLIC_EARLY_ACCESS_URL=https://api.vylnar.app/v1/early-access`. No secret is used by CI and no image is pushed to a
registry; deployment is done from pyrlyn/infra (`docs/vylnar-landing.md`).
