#!/usr/bin/env bash
# REVIEW ONLY. Never run from a deployment workflow or merge this temporary job.
set -euo pipefail
cd "$(dirname "$0")/../.."
commit="$(git rev-parse HEAD)"
[[ "$commit" =~ ^[a-f0-9]{40}$ && "${EXPECTED_CAPTURE_SHA:-}" == "$commit" ]]
[[ "${CI:-}" == true && "$(uname -s)" == Linux && "$(uname -m)" == x86_64 ]]
# Do not capture over or accept existing baselines. Raw candidates require a human review.
test ! -e tests/e2e/__screenshots__
export GA_MEASUREMENT_ID=off POSTHOG_KEY="" PUBLIC_EARLY_ACCESS_ENABLED=false
export PUBLIC_EARLY_ACCESS_URL=https://subscriptions.pyrlyn.dev/v1/subscriptions
node --input-type=module -e 'import {launchBrowser} from "./tests/support/browser.mjs"; const b=await launchBrowser(); console.log("Verified candidate browser:",b.version()); await b.close()'
pnpm run typecheck
pnpm run build
pnpm run build:signup-preview
node scripts/ci/prepare-cloudflare-static.mjs
review=build/browser-candidate-review
mkdir -p "$review"
pnpm exec landing-kit manifest --dir build/site --out "$review/closed-pretest.json" --commit "$commit"
pnpm exec landing-kit manifest --dir build/signup-preview --out "$review/signup-pretest.json" --commit "$commit"
# Existing route, mobile, axe, CSP and synthetic-only API/Turnstile regression suite.
VYLNAR_CAPTURE_BROWSER=locked-chromium pnpm run test:artifact
# This explicit update operation is limited to this disposable review-only job.
pnpm run visual:capture
pnpm run test:visual
# Check that exactly the intended raw files exist and record all PNG digests.
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
const root = 'tests/e2e/__screenshots__'
const prefix = 'pw-1.66.1-noble-amd64-6e4815b5/linux-x64'
const files = []
async function scan(dir) {
  for (const entry of await readdir(dir, {withFileTypes:true})) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) await scan(path)
    else {assert.ok(entry.isFile() && path.endsWith('.png'),path); files.push(relative(root,path))}
  }
}
await scan(root)
const expected=[]
for(const variant of ['closed','signup']) for(const project of ['desktop-light','desktop-dark','mobile-light','mobile-dark']) {
  const path=prefix+'/'+variant+'/'+project+'/landing.visual.spec.mjs/'
  expected.push(path+'landing.png')
  if(project.startsWith('mobile-'))expected.push(path+'nav.png')
  if(variant==='signup')expected.push(path+'dialog.png')
}
assert.deepEqual(files.sort(),expected.sort())
assert.equal(files.length,16)
const proof=[]
for(const file of files) {
  const bytes=await readFile(join(root,file))
  assert.ok(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),file)
  proof.push({file,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')})
}
await writeFile('build/browser-candidate-review/png-sha256.json',JSON.stringify({commit:process.env.EXPECTED_CAPTURE_SHA,renderer:'pw-1.66.1-noble-amd64-6e4815b5',candidateOnly:true,files:proof},null,2)+'\n')
JS
# Negative check: no normal compare may learn a missing or mismatched baseline.
snapshot=tests/e2e/__screenshots__/pw-1.66.1-noble-amd64-6e4815b5/linux-x64/closed/desktop-light/landing.visual.spec.mjs/landing.png
cp "$snapshot" "$review/original-baseline.tmp"
trap 'cp "$review/original-baseline.tmp" "$snapshot"; rm -f "$review/original-baseline.tmp"' EXIT
rm "$snapshot"
if VYLNAR_VISUAL_VARIANT=closed pnpm exec playwright test --project desktop-light --grep 'landing @visual' --update-snapshots=none > "$review/missing-baseline.log" 2>&1; then
  echo "ERROR: missing snapshot unexpectedly accepted" >&2; exit 1
fi
grep -Ei "snapshot.*(does not exist|doesn.t exist|missing|not found)|no snapshot" "$review/missing-baseline.log"
test ! -e "$snapshot"
cp "$review/original-baseline.tmp" "$snapshot"
# A different genuine candidate image is a safe deterministic mismatch fixture.
cp tests/e2e/__screenshots__/pw-1.66.1-noble-amd64-6e4815b5/linux-x64/closed/mobile-light/landing.visual.spec.mjs/landing.png "$snapshot"
if VYLNAR_VISUAL_VARIANT=closed pnpm exec playwright test --project desktop-light --grep 'landing @visual' --update-snapshots=none > "$review/changed-baseline.log" 2>&1; then
  echo "ERROR: mismatched snapshot unexpectedly accepted" >&2; exit 1
fi
grep -Ei "different|mismatch|expected.*pixel|image.*size" "$review/changed-baseline.log"
cmp -s "$snapshot" tests/e2e/__screenshots__/pw-1.66.1-noble-amd64-6e4815b5/linux-x64/closed/mobile-light/landing.visual.spec.mjs/landing.png
cp "$review/original-baseline.tmp" "$snapshot"
rm "$review/original-baseline.tmp"
trap - EXIT
# Negative exact-artifact integrity check in the same disposable job.
cp build/signup-preview/index.html "$review/original-index.tmp"
trap 'cp "$review/original-index.tmp" build/signup-preview/index.html; rm -f "$review/original-index.tmp"' EXIT
printf '\n<!-- candidate-only integrity test -->\n' >> build/signup-preview/index.html
if pnpm exec landing-kit verify --dir build/signup-preview --manifest "$review/signup-pretest.json" --commit "$commit" > "$review/changed-artifact.log" 2>&1; then
  echo "ERROR: mutated artifact unexpectedly accepted" >&2; exit 1
fi
grep -Ei 'manifest|mismatch|digest|changed' "$review/changed-artifact.log"
cp "$review/original-index.tmp" build/signup-preview/index.html
rm "$review/original-index.tmp"
trap - EXIT
# Restored exact raw candidates and artifacts must pass the normal immutable tests again.
pnpm run test:visual
pnpm exec landing-kit verify --dir build/site --manifest "$review/closed-pretest.json" --commit "$commit"
pnpm exec landing-kit verify --dir build/signup-preview --manifest "$review/signup-pretest.json" --commit "$commit"
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
const manifest=JSON.parse(await readFile('build/browser-candidate-review/png-sha256.json','utf8'))
assert.equal(manifest.files.length,16)
for (const {file,bytes,sha256} of manifest.files) {
  const raw=await readFile('tests/e2e/__screenshots__/'+file)
  assert.equal(raw.length,bytes,file)
  assert.equal(createHash('sha256').update(raw).digest('hex'),sha256,file)
}
JS
printf 'Review-only: all baseline and artifact comparisons passed; expected negatives rejected; no deployment authorization.\n' > "$review/result.txt"
