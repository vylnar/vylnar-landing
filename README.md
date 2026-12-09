# Vylnar Aurora

Standalone static Astro landing with a separate searchable Docs catalog.
Light and dark use the supplied D artwork in public/. The workspace, app tiles
and feature thumbnails are illustrative HTML and SVG. They do not control a Mac.
The pre-release page contains no active downloads, price or release date.

## Local checks

From landings/vylnar, install the pinned Node and pnpm with mise install.
Run mise run dev for development or mise run ci to install from the lockfile,
type-check, build and test. Chrome is required for browser tests. The tests
start a temporary loopback preview, intercept signup with synthetic data,
exercise keyboard and retry behavior and check navigation. They save desktop
and mobile screenshots in build/screenshots and run axe on 1511 and 390 px
in both themes. Use mise run preview for manual review on port 4321.

## Integration

The build defaults to the relative path /v1/early-access. The static image
alone cannot store requests. For local integration only, build with
PUBLIC_EARLY_ACCESS_URL=http://127.0.0.1:8788/v1/early-access and preview
at http://127.0.0.1:4321. Use an isolated test endpoint with that exact
allowed origin. Use synthetic addresses under example.test only.

POST application/json with email, consent (true), consent_version
(early-access-v1) and an empty website honeypot. Only 202 confirms receipt.
Do not add analytics or include email in URLs, logs or persistent storage.
The only local preference is the selected theme. The consent version must
change together with the server when the wording changes.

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
