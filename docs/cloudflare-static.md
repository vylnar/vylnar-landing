# Temporary Cloudflare static deployment

This workflow is opt-in and manual-only (`cloudflare-static`, **Run workflow** on `main`).
It does not replace the existing Docker workflows or change the regular infrastructure deployment.
The existing pinned mise/Astro CI builds and tests both the default Coming Soon site and the opt-in
signup variant (`build/signup-preview`). The manual deployment selects the exact enabled variant
after type-check, browser/accessibility, synthetic signup fixtures and reviewed visual comparisons.
Provider metadata is prepared before testing. The same enabled artifact is verified after staging at
`build/site`, without rebuild. The pinned shared CI verifies the immutable site and proof artifact IDs,
commit/run/attempt/repository identity, archive digests and exact manifest before provider access. Both deployment modes use this tested enabled
variant; analytics stay off. Tests must not submit production records. Canonical URLs and routes are preserved. The workflow adds the deploy-only `_headers` policy and `/healthz` response,
matching the current nginx security/cache policy and preventing worker preview URLs from being indexed.

## Preconditions (manual provisioning, outside this repository)

Provision a **dedicated temporary Cloudflare Worker** with static assets and no custom domain or
routes. Do not reuse an existing production Worker. The organization must explicitly authorize the
account and the deploy token. Add these repository Actions variables and the single scoped secret:

- `CLOUDFLARE_ACCOUNT_ID`: the intended Cloudflare account ID.
- `CLOUDFLARE_WORKER_NAME`: the exact dedicated temporary Worker name.
- `CLOUDFLARE_STATIC_API_TOKEN`: only Workers Scripts Edit on that specific account. Do not grant DNS,
  zone, or route management and do not use a global key. Keep this token in Actions Secrets, never in
  a variable, CUE, build arguments, or a local config.

The shared workflow in `pyrlyn/ci` is pinned to the exact reviewed and merged commit in
`ci/cue/actions.cue` (then `mise run ci:gen` for future updates).

Select `preview` (default) for a new Worker version that does **not** switch production traffic.
Verify the preview HTTPS page, `/roadmap/`, `/docs/`, `/docs/privacy/`, `/healthz`, all links and assets,
headers, enabled signup UI and missing-path 404. Verify only isolated synthetic signup fixtures; do not post to production from preview. The artifact belongs to the exact same
run and Git commit. Only after review, dispatch with `production` to deploy the same verified static
site to the dedicated Worker. The shared workflow uses pinned Wrangler and static assets only;
no runtime Worker script, no database, and no DNS or custom-domain binding in either mode.

## Domains and rollback

The established canonical site is `https://vylnar.app/`; `https://vylnar.com/` currently redirects to it.
Both hostnames remain out of workflow config. Preserve the existing redirect and do **not** touch
`api.vylnar.app` when switching the landing. An authorized owner must separately verify the preview,
record current DNS/origin/redirect settings, review SSL/headers and approve the actual cutover.
If that is approved, bind the exact `.app` hostname to the dedicated Worker from the dashboard without
changing the existing `.com` redirect; verify DNS, HTTPS and all routes, including rollback restoration.
Keep the previous infrastructure origin intact until acceptance. A failed cutover is rolled back by
restoring the recorded previous `.app` origin/route and `.com` redirect, not by deleting a zone or Worker.
