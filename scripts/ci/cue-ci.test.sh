#!/usr/bin/env bash
# Tests for `cue-ci.sh check`: it passes when the committed workflows match ci/cue and fails when one does not.
# A committed hand edit is simulated by staging it; the index and the files are restored afterwards.
set -euo pipefail

readonly root="$(cd "$(dirname "$0")/../.." && pwd)"
readonly script="$root/scripts/ci/cue-ci.sh"
readonly files=(test.yml docker-build.yml ci-command.yml)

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

echo "cue-ci tests passed"
