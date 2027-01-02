#!/usr/bin/env bash
# Tests for `cue-ci.sh check`: it passes when the committed workflows match ci/cue and fails when one does not.
# A committed hand edit is simulated by staging it; the index and the files are restored afterwards.
set -euo pipefail

readonly root="$(cd "$(dirname "$0")/../.." && pwd)"
readonly script="$root/scripts/ci/cue-ci.sh"
readonly files=(test.yml docker-build.yml ci-command.yml cloudflare-static.yml)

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

# All real renderer gates keep the pinned container, exact checkout, and fail-closed controls.
(cd "$root/ci/cue" && cue export . -e workflows --out json) | python3 -c '
import json, sys
w=json.load(sys.stdin)
assert set(w) == {"test", "docker-build", "ci-command", "cloudflare-static"}
renderer="mcr.microsoft.com/playwright@sha256:6e4815b5ff11cda4a541946976a4d75be8ad3aa034198628327e1e251067d79e"
trust="Trust only the checked-out renderer workspace"
predeploy="Build, test and verify exact static artifacts"
config="Generated workflows match ci/cue"
def names(job): return [s.get("name", "") for s in job["steps"]]
def step(job,name): return job["steps"][names(job).index(name)]
def renderer_gate(job,needs_config):
    assert job["container"] == {"image": renderer,"options":"--ipc=host"}
    assert job["steps"][0]["with"] == {"persist-credentials":False}
    assert names(job).index(trust)<names(job).index(predeploy)
    assert step(job,trust)["run"] == "\n".join([
        "test -n \"$GITHUB_WORKSPACE\"",
        "test \"$(pwd -P)\" = \"$(cd \"$GITHUB_WORKSPACE\" && pwd -P)\"",
        "test -d \"$GITHUB_WORKSPACE/.git\"",
        "git config --global --add safe.directory \"$(pwd -P)\"",
        "test \"$(git rev-parse --show-toplevel)\" = \"$(pwd -P)\"",
        "test \"$(git rev-parse HEAD)\" = \"$GITHUB_SHA\"",
    ])
    assert step(job,predeploy)["run"]=="mise run predeploy"
    if needs_config:
        assert names(job).index(trust)<names(job).index(config)<names(job).index(predeploy)
        assert step(job,config)["env"]=={"MISE_PYTHON_VERSION":"3.12.16"}
        assert step(job,config)["run"]=="mise install python@3.12.16 && mise exec -- python3 --version && mise run ci:check"
    assert "secrets." not in json.dumps(job)

def upload(job,name,prefix,path,id):
    s=step(job,name)
    assert s["id"]==id and s["with"]["name"]==prefix+"-${{ github.sha }}-${{ github.run_id }}-${{ github.run_attempt }}"
    assert s["with"]["path"]==path and s["with"]["if-no-files-found"]=="error"

cf=w["cloudflare-static"]
assert set(cf["on"])=={"workflow_dispatch"}
assert cf["on"]["workflow_dispatch"]["inputs"]["mode"]["default"]=="preview"
assert cf["on"]["workflow_dispatch"]["inputs"]["mode"]["options"]==["preview","production"]
assert cf["permissions"]=={"contents":"read"}
build,deploy=(cf["jobs"][name] for name in ("build","deploy"))
guard="github.event_name == {q}workflow_dispatch{q} && github.ref == {q}refs/heads/main{q}".format(q=chr(39))
assert build["if"]==deploy["if"]==guard
assert build["env"]["PUBLIC_EARLY_ACCESS_ENABLED"]=="false"
assert build["env"]["PUBLIC_EARLY_ACCESS_URL"]=="https://subscriptions.pyrlyn.dev/v1/subscriptions"
assert build["env"]["VYLNAR_DEPLOY_TARGET"]=="cloudflare"
renderer_gate(build,True)
assert deploy["needs"]==["build"] and deploy["permissions"]=={"actions":"read"}
assert deploy["secrets"]=={"cloudflare_api_token":"${{ secrets.CLOUDFLARE_STATIC_API_TOKEN }}"}
assert deploy["uses"]=="pyrlyn/ci/.github/workflows/cloudflare-static.yml@19e5b225898a3dc57e4c42eacafe5e31606c8ed7"
assert deploy["with"]=={"worker_name":"${{ vars.CLOUDFLARE_WORKER_NAME }}","account_id":"${{ vars.CLOUDFLARE_ACCOUNT_ID }}","mode":"${{ inputs.mode }}","require_landing_proof":True,"static_artifact_id":"${{ needs.build.outputs.static_artifact_id }}","proof_artifact_id":"${{ needs.build.outputs.proof_artifact_id }}"}
assert build["outputs"]=={"static_artifact_id":"${{ steps.site.outputs.artifact-id }}","proof_artifact_id":"${{ steps.proof.outputs.artifact-id }}"}
assert "landing-kit verify --dir build/site --manifest build/landing-proof.json" in step(build,"Promote the exact tested signup artifact for upload")["run"]
assert names(build).index(predeploy)<names(build).index("Promote the exact tested signup artifact for upload")<names(build).index("Upload exact signup artifact manifest")<names(build).index("Upload static site from this run")
upload(build,"Upload exact signup artifact manifest","landing-proof","build/landing-proof.json","proof")
upload(build,"Upload static site from this run","static-site","build/site","site")

normal=w["test"]
assert set(normal["on"]["pull_request"]["types"])=={"opened","reopened","ready_for_review","synchronize"}
assert "draft" in normal["jobs"]["config"]["if"] and "draft" in normal["jobs"]["typecheck"]["if"]
testjob=normal["jobs"]["test"]
assert testjob["needs"]==["config","typecheck"]
renderer_gate(testjob,False)
assert names(testjob).index(predeploy)<names(testjob).index("Upload exact tested default site for packaging")
upload(testjob,"Upload exact tested default site for packaging","verified-default-site","build/site","site")
upload(testjob,"Upload tested default artifact receipt","verified-default-manifest","build/site.manifest.json","proof")
call=normal["jobs"]["docker"]
assert call["needs"]==["test"] and call["with"]=={"verified_artifact":True,"static_artifact_id":"${{ needs.test.outputs.static_artifact_id }}","proof_artifact_id":"${{ needs.test.outputs.proof_artifact_id }}"}

db=w["docker-build"]; build,docker=db["jobs"]["build"],db["jobs"]["docker"]
renderer_gate(build,True)
assert docker["needs"]==["build"] and "needs.build.result" in docker["if"]
assert names(build).index(predeploy)<names(build).index("Upload exact tested default site for packaging")
upload(build,"Upload exact tested default site for packaging","verified-default-site","build/site","site")
upload(build,"Upload tested default artifact receipt","verified-default-manifest","build/site.manifest.json","proof")
assert names(docker).index("Require exact distinct same-run artifact IDs")<names(docker).index("Download exact tested default site")
assert names(docker).index("Download tested default artifact receipt")<names(docker).index("Verify the default artifact before packaging")<names(docker).index("Package the exact tested default artifact into the production image")
assert names(docker).index("Verify image uid, health and exact embedded site manifest")<names(docker).index("Save the image archive")<names(docker).index("Upload the image archive")
for name in ["Download exact tested default site","Download tested default artifact receipt"]:
    assert "artifact-ids" in step(docker,name)["with"] and step(docker,name)["with"]["digest-mismatch"]=="error"
assert "docker build" not in json.dumps(build) and "mise run predeploy" not in json.dumps(docker)
assert "pull_request" in step(docker,"Save the image archive")["if"] and "pull_request" in step(docker,"Upload the image archive")["if"]
'
echo "cue-ci tests passed"
