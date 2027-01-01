#!/usr/bin/env bash
# Tests for `cue-ci.sh check`: it passes when the committed workflows match ci/cue and fails when one does not.
# A committed hand edit is simulated by staging it; the index and the files are restored afterwards.
set -euo pipefail

readonly root="$(cd "$(dirname "$0")/../.." && pwd)"
readonly script="$root/scripts/ci/cue-ci.sh"
readonly files=(test.yml docker-build.yml ci-command.yml cloudflare-static.yml browser-candidate.yml)

cd "$root"
if ! git diff --quiet -- .github/workflows || ! git diff --cached --quiet -- .github/workflows; then
  echo "cue-ci test: .github/workflows has uncommitted changes; commit or stash them first" >&2
  exit 1
fi

bash "$script" check > /dev/null || { echo "FAIL: check rejects workflows that match ci/cue" >&2; exit 1; }

for name in "${files[@]}"; do
  file=".github/workflows/$name"
  echo "# edited by hand" >> "$file"
  git add -- "$file"
  status=0
  bash "$script" check > /dev/null 2>&1 || status=$?
  git reset -q -- "$file"
  git checkout -q -- "$file"
  if [[ "$status" -eq 0 ]]; then
    echo "FAIL: check accepts a hand-edited $name" >&2
    exit 1
  fi
done

# The temporary deployment must remain manual-only, main-only, verified and secret-scoped.
(cd "$root/ci/cue" && cue export . -e 'workflows["cloudflare-static"]' --out json) | python3 -c '
import json, sys
workflow = json.load(sys.stdin)
assert set(workflow["on"]) == {"workflow_dispatch"}
mode = workflow["on"]["workflow_dispatch"]["inputs"]["mode"]
assert mode["default"] == "preview" and mode["options"] == ["preview", "production"]
assert workflow["permissions"] == {"contents": "read"}
build, deploy = (workflow["jobs"][name] for name in ("build", "deploy"))
guard = "github.event_name == {q}workflow_dispatch{q} && github.ref == {q}refs/heads/main{q}".format(q=chr(39))
assert build["if"] == deploy["if"] == guard
assert build["env"]["PUBLIC_EARLY_ACCESS_ENABLED"] == "false"
assert build["env"]["PUBLIC_EARLY_ACCESS_URL"] == "https://subscriptions.pyrlyn.dev/v1/subscriptions"
assert "secrets." not in json.dumps(build)
assert deploy["needs"] == ["build"] and deploy["permissions"] == {"actions": "read"}
assert deploy["secrets"] == {"cloudflare_api_token": "${{ secrets.CLOUDFLARE_STATIC_API_TOKEN }}"}
assert deploy["uses"] == "pyrlyn/ci/.github/workflows/cloudflare-static.yml@5f98af1140ca6843b364d1b9660b3ec9c90c045f"
assert deploy["with"] == {"worker_name": "${{ vars.CLOUDFLARE_WORKER_NAME }}", "account_id": "${{ vars.CLOUDFLARE_ACCOUNT_ID }}", "mode": "${{ inputs.mode }}"}
steps = build["steps"]
assert [step.get("run") for step in steps if "run" in step] == ["mise run ci:check", "mise run ci", "mise exec -- node scripts/ci/prepare-cloudflare-static.mjs && mv build/site build/default-site && mv build/signup-preview build/site"]
assert steps[-1]["with"]["name"] == "static-site-${{ github.sha }}" and steps[-1]["with"]["path"] == "build/site"
'

# The temporary screenshot candidate cannot run production or use credentials.
(cd "$root/ci/cue" && cue export . -e 'workflows["browser-candidate"]' --out json) | python3 -c '
import json, sys
w=json.load(sys.stdin)
assert set(w["on"]) == {"pull_request"}
assert w["on"]["pull_request"]["types"] == ["opened","synchronize","reopened"]
assert w["permissions"] == {"contents":"read"}
assert set(w["jobs"]) == {"capture"}
j=w["jobs"]["capture"]
assert "github.event.pull_request.draft" in j["if"]
assert "github.event.pull_request.head.repo.full_name == github.repository" in j["if"]
assert "pickme/vylnar-visual-capture" in j["if"] and "github.base_ref" in j["if"]
assert j["container"]["image"] == "mcr.microsoft.com/playwright@sha256:6e4815b5ff11cda4a541946976a4d75be8ad3aa034198628327e1e251067d79e"
assert j["steps"][0]["with"] == {"persist-credentials":False,"ref":"${{ github.event.pull_request.head.sha }}"}
assert j["steps"][2] == {
    "name": "Trust only the checked-out review workspace",
    "env": {"EXPECTED_CAPTURE_SHA": "${{ github.event.pull_request.head.sha }}"},
    "run": "\n".join([
        "test -n \"$GITHUB_WORKSPACE\"",
        "test \"$(pwd -P)\" = \"$(cd \"$GITHUB_WORKSPACE\" && pwd -P)\"",
        "test -d \"$GITHUB_WORKSPACE/.git\"",
        "git config --global --add safe.directory \"$(pwd -P)\"",
        "test \"$(git rev-parse --show-toplevel)\" = \"$(pwd -P)\"",
        "test \"$(git rev-parse HEAD)\" = \"$EXPECTED_CAPTURE_SHA\"",
    ]),
}
assert j["steps"][3] == {
    "name": "Generated workflows match ci/cue",
    "env": {"MISE_PYTHON_VERSION": "3.12.16"},
    "run": "mise install python@3.12.16 && mise exec -- python3 --version && mise run ci:check",
}
assert "secrets." not in json.dumps(w) and "id-token" not in json.dumps(w)
assert "workflow_dispatch" not in json.dumps(w) and "pull_request_target" not in json.dumps(w)
assert all("browser-candidate-" in s["with"]["name"] for s in j["steps"][-2:])
assert [s["with"]["path"] for s in j["steps"][-2:]] == ["tests/e2e/__screenshots__","build/browser-candidate-review"]
'

echo "cue-ci tests passed"
