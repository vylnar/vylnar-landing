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
Run `mise run dev` for development or `mise run ci` to install from the lockfile,
type-check, build and test. Install lockfile-pinned Chromium with `mise exec -- pnpm run browser:install`;
the two legacy credit/roadmap tests use ordinary installed Chrome unless the exact pinned renderer is explicitly selected. The tests
start a temporary loopback preview, intercept signup with synthetic data,
exercise keyboard and retry behavior and check navigation. They save desktop
and mobile screenshots in build/screenshots and run axe on 1511 and 390 px
in both themes, on the open verification dialog as well. Use mise run preview for manual review on port 4321.

## Early access

With the switch on, the panel under the hero (src/components/EarlyAccess.astro) holds the single early access form.
The header CTA focuses its email field, and scrolls only when the field is outside the viewport. Links on other pages lead
to the same form.

A valid form opens the "Verify you’re human" dialog (src/components/VerifyDialog.astro).
Continue requires a fresh Turnstile token and checked processing consent. Cancel, Close and
Escape send no signup request and preserve entered values. The widget loads only when
the dialog opens; it does not receive the email or platform choices.

The form never submits natively: it has no `method` and the inputs have no `name`;
the submit button is disabled until the client script enables it, and a `<noscript>`
note asks to enable JavaScript. After verification it sends one JSON POST with
`mode: 'cors'` and `credentials: 'omit'`. Consent v2 covers the email and selected
platforms. The distinct lowercase platform slugs are `macos`, `windows`, and
`linux`; macOS is initially selected, and visitors can select other versions.
The approved endpoint and payload are documented below.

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

The endpoint is `action` and `data-url` on the form. The approved production
endpoint is `https://subscriptions.pyrlyn.dev/v1/subscriptions`. Only that exact
URL or an isolated `http://127.0.0.1:<port>/v1/subscriptions` fixture override is
accepted at build time through `PUBLIC_EARLY_ACCESS_URL`. No secrets belong in
this value. Keep `PUBLIC_EARLY_ACCESS_ENABLED=false` for closed collection
and enable it explicitly for the reviewed production preview.

### Spam protection and consent

Cloudflare Turnstile is loaded from `https://challenges.cloudflare.com` only
when the visitor opens the verification dialog. The official explicit-render
widget uses the public Vylnar sitekey and action `subscribe`. No fake human
checkbox, separate proof-of-work request, third-party analytics, cookies sent by
our signup request, or direct database credential is used. A failed, expired,
or cancelled widget cannot submit; a retry opens a new verification session.
Only a completed challenge and checked processing consent enable Continue.

The form sends exactly one JSON POST per attempt to the approved endpoint:

```json
{"email":"fixture@example.test","domain":"vylnar.app","slugs":["windows","linux"],"consent":true,"consent_version":"early-access-v2","website":"","turnstileToken":"synthetic-fixture-token"}
```

The API records selected platforms atomically after validation. A token is used
once; network failures never automatically retry a potentially consumed token.
Only HTTP 202 confirms receipt (including duplicates). Invalid input,
verification failure, rate limits, unavailable service, timeouts and other
network errors have accessible status messages; input and consent are preserved
for a manual retry, while confirmed receipt resets them. A nonempty honeypot
blocks submission. This is **early access only**, not marketing or billing.

The static Coming Soon build does not load Turnstile or collect anything.
The enabled preview retains hash-based CSP, adding only the exact API connect
origin and official Turnstile script/frame origin. Before release, use isolated
fixtures to verify pending/success/error/expired/cancelled states, no request
before verification, exact platform batch and consent v2, and CSP. Do not
submit test records to production. Verify the current central API and approved
Access/retention policy before enabling production collection.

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

Every page also carries a hash-based Content Security Policy as a `<meta http-equiv>` tag that
Astro generates at build time (`security.csp` in astro.config.mjs). Default builds admit only
same-origin scripts, hashes of Astro's inline scripts, and the precise Cloudflare Web Analytics
beacon paths used by edge injection. Enabled builds additionally permit the exact central API
connect origin and official Turnstile script/frame origin. Cloudflare's proxied beacon reports to
same-origin `/cdn-cgi/rum`; app-managed analytics and other third-party origins remain prohibited.
Do not add `is:inline` scripts with a body (Astro does not hash them); put such code in `public/` as a same-origin file, like
`public/theme.js`. tests/csp.test.mjs checks both policies, and browser fixture tests check CSP.

```sh
docker build -t vylnar-preview .
docker build -f docker/static/Dockerfile --build-context conf=docker/static -t vylnar-static build/site
docker run --rm --read-only --tmpfs /tmp --cap-drop ALL -p 127.0.0.1:8080:8080 vylnar-preview
```

Only after rollout approval, serve over HTTPS and ensure the separately approved central
subscription backend is ready. Keep the exact production endpoint in `PUBLIC_EARLY_ACCESS_URL`
and never put secrets in this value. Verify CORS, proxy IP handling, body logging restrictions,
rate limits, retention and consent before collection. Roll back by disabling collection and
reverting the static artifact. No email service is included.

A temporary, manually dispatched [Cloudflare static Worker workflow](docs/cloudflare-static.md)
can upload a preview version or deploy the verified enabled signup artifact with the approved
central endpoint. It never runs on push or pull request or changes any custom domain or DNS record.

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
| `test.yml` | push to `main`, pull requests, manual, `/ci` | `config / cue` (generated workflows match `ci/cue`) and `typecheck`, then `test` (`mise run predeploy`: exact build, functional, axe and reviewed visual gate), then `docker-build.yml` (not on push) |
| `ci-command.yml` | comment on a pull request | Starts `test.yml` for a `/ci`, `run ci` or `запусти ci` comment |
| `docker-build.yml` | push to `main`, `test.yml`, manual | Direct runs verify the two static variants; called runs receive the exact checked artifact IDs. Packages the tested default artifact into `vylnar-landing:<sha12>` and verifies the exact embedded site. On push to `main` and manual runs it uploads `vylnar-landing-<sha12>-amd64.tar.gz` (a `docker save` archive) as the `vylnar-landing-image` artifact for the infra deploy |
| `cloudflare-static.yml` | manual on `main` only | Prepares provider metadata before testing both variants, uploads the tested enabled signup build and its immutable proof to the shared pinned verifier. No DNS changes. |

A failed job stops the rest. A pull request starts CI once, when it is opened, reopened, updated or marked ready for review;
draft jobs are skipped. After that, someone with write access comments `/ci` to run it for the last commit.

Production build arguments (public, never secrets): `GA_MEASUREMENT_ID=off`, empty `POSTHOG_KEY`,
`PUBLIC_EARLY_ACCESS_URL=https://subscriptions.pyrlyn.dev/v1/subscriptions`. No secret is used by CI and no image is pushed to a
registry; regular origin deployment is done from pyrlyn/infra (`docs/vylnar-landing.md`). The separately scoped manual Cloudflare workflow uses only its explicit deployment secret.

### Mandatory visual and exact-artifact checks

`mise run predeploy` runs the normal functional and visual gates on the
Linux/amd64 Playwright 1.66.1 image pinned by digest in CUE. Each intended
static variant is built once. The exact file tree is hashed before the tests
and verified afterwards; deploy receipts are issued only after both suites
pass. For the manual Cloudflare workflow, provider metadata is prepared
before testing and the same checked signup tree is promoted without rebuild.
Docker packaging downloads the same-run tested default artifact and receipt,
then verifies its embedded file tree and health check. PRs do not deploy.

The 16 reviewed PNG baselines (desktop/mobile × light/dark, closed/signup,
mobile navigation and signup dialog) come from the actual isolated capture
run documented in [landing visual baseline provenance](docs/design/landing-visual-baselines.md).
Normal `pnpm run test:visual` never learns or updates snapshots. For an
intentional design change, review candidate PNGs on the same renderer and
update the versioned baseline and its provenance together; do not accept
snapshots merely because they were generated. The local explicit
`pnpm run visual:capture` is only for a separately reviewed candidate.
