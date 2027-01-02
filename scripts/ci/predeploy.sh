#!/usr/bin/env bash
# Build each intended variant once, then test and prove the same bytes.
set -euo pipefail
cd "$(dirname "$0")/../.."
# Retire only previous generated receipts before any work. A failed run must not
# leave an earlier proof-looking file behind in the local workspace.
rm -f build/site.manifest.json build/landing-proof.json
trap 'status=$?; if [[ "$status" -ne 0 ]]; then rm -f build/site.manifest.json build/landing-proof.json; fi' EXIT
commit="$(git rev-parse HEAD)"
if [[ -n "${GITHUB_SHA:-}" && "$GITHUB_SHA" != "$commit" ]]; then
  echo "Checked-out commit differs from workflow commit" >&2
  exit 1
fi
target="${VYLNAR_DEPLOY_TARGET:-default}"
case "$target" in default|cloudflare) ;; *) echo "Unknown predeploy target" >&2; exit 2;; esac
export GA_MEASUREMENT_ID=off POSTHOG_KEY=""
export PUBLIC_EARLY_ACCESS_ENABLED=false
export PUBLIC_EARLY_ACCESS_URL=https://subscriptions.pyrlyn.dev/v1/subscriptions
pnpm run typecheck
pnpm run build
pnpm run build:signup-preview
if [[ "$target" == cloudflare ]]; then
  node scripts/ci/prepare-cloudflare-static.mjs
fi
# These first manifests are only mutation guards, not evidence of passing tests.
pnpm exec landing-kit manifest --dir build/site --out build/site.pretest.json --commit "$commit"
pnpm exec landing-kit manifest --dir build/signup-preview --out build/signup-preview.pretest.json --commit "$commit"
VYLNAR_CAPTURE_BROWSER=locked-chromium pnpm run test:artifact
pnpm run test:visual
pnpm exec landing-kit verify --dir build/site --manifest build/site.pretest.json --commit "$commit"
pnpm exec landing-kit verify --dir build/signup-preview --manifest build/signup-preview.pretest.json --commit "$commit"
# Issue the deploy receipts only after both suites and exact byte checks pass.
pnpm exec landing-kit manifest --dir build/site --out build/site.manifest.json --commit "$commit"
pnpm exec landing-kit manifest --dir build/signup-preview --out build/landing-proof.json --commit "$commit"
pnpm exec landing-kit verify --dir build/site --manifest build/site.manifest.json --commit "$commit"
pnpm exec landing-kit verify --dir build/signup-preview --manifest build/landing-proof.json --commit "$commit"
