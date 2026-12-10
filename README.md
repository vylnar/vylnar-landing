# Vylnar Aurora

Standalone static Astro landing with a separate searchable Docs catalog.
Light and dark use the supplied D artwork in public/. The workspace, app tiles
and feature thumbnails are illustrative HTML and SVG. They do not control a Mac.
The pre-release page contains no active downloads, price or release date.

## Local checks

From the repository root, install the pinned Node and pnpm with mise install.
Run mise run dev for development or mise run ci to install from the lockfile,
type-check, build and test. Chrome is required for browser tests. The tests
start a temporary loopback preview, intercept signup with synthetic data,
exercise keyboard and retry behavior and check navigation. They save desktop
and mobile screenshots in build/screenshots and run axe on 1511 and 390 px
in both themes. Use mise run preview for manual review on port 4321.

## Early access

The `#early-access` section has the early access signup form restored from before
pyrlyn/landings#36 (the repository this landing was moved out of). The hero and footer "Get Early Access" links scroll to the
section and focus the email field.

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
integration. Never put secrets in this value.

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
domain root. Both image builds are local; CI builds the image but publishes it to no registry (see CI).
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

## Provenance

This repository was split out of `landings/vylnar/` in [pyrlyn/landings](https://github.com/pyrlyn/landings) on
2026-12-10 with `git filter-repo --subdirectory-filter`, so the history of that directory is kept. References above to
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
| `test.yml` | push to `main`, pull requests, manual | `config / cue` (generated workflows match `ci/cue`) and `test` (`mise run ci`: type-check, build, browser and axe tests) |
| `docker-build.yml` | push to `main`, pull requests, manual | Builds `vylnar-landing:<sha12>` with the production build arguments, checks it, builds the static image. On push to `main` and manual runs it uploads `vylnar-landing-<sha12>-amd64.tar.gz` (a `docker save` archive) as the `vylnar-landing-image` artifact for the infra deploy |

Production build arguments (public, never secrets): `GA_MEASUREMENT_ID=G-PEKYP8FNEL`, empty `POSTHOG_KEY`,
`PUBLIC_EARLY_ACCESS_URL=https://api.vylnar.app/v1/early-access`. No secret is used by CI and no image is pushed to a
registry; deployment is done from pyrlyn/infra (`docs/vylnar-landing.md`).
