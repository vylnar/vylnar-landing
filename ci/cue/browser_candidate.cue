// TEMPORARY review-only capture; remove after explicit candidate review.
// No production job changes in this draft.
package ci

import "cue.dev/x/githubactions"

workflows: "browser-candidate": githubactions.#Workflow & {
  name: "browser baseline candidate (review only)"
  on: pull_request: types: ["opened", "synchronize", "reopened"]
  permissions: contents: "read"
  jobs: capture: {
    if: "github.event.pull_request.draft && github.event.pull_request.head.repo.full_name == github.repository && github.head_ref == 'pickme/vylnar-visual-capture' && github.base_ref == 'main'"
    "runs-on": "ubuntu-24.04"
    "timeout-minutes": 25
    container: {
      image: "mcr.microsoft.com/playwright@sha256:6e4815b5ff11cda4a541946976a4d75be8ad3aa034198628327e1e251067d79e"
      options: "--ipc=host"
    }
    defaults: run: shell: "bash"
    steps: [
      {uses: actions.checkout.ref, with: {"persist-credentials": false, ref: "${{ github.event.pull_request.head.sha }}"}},
      commonSteps.mise,
      // Checkout registers safe.directory in a temporary HOME, not the container's later steps.
      {name: "Trust only the checked-out review workspace",
        env: {EXPECTED_CAPTURE_SHA: "${{ github.event.pull_request.head.sha }}"},
        run: """
          test -n "$GITHUB_WORKSPACE"
          test "$(pwd -P)" = "$(cd "$GITHUB_WORKSPACE" && pwd -P)"
          test -d "$GITHUB_WORKSPACE/.git"
          git config --global --add safe.directory "$(pwd -P)"
          test "$(git rev-parse --show-toplevel)" = "$(pwd -P)"
          test "$(git rev-parse HEAD)" = "$EXPECTED_CAPTURE_SHA"
          """},
      // The pinned Playwright image lacks Python, required by the existing CUE annotation/check scripts.
      {name: "Generated workflows match ci/cue",
        env: {MISE_PYTHON_VERSION: "3.12.16"},
        run: "mise install python@3.12.16 && mise exec -- python3 --version && mise run ci:check"},
      {name: "Install exact locked dependencies", run: "mise run install"},
      {name: "Capture and compare both built modes; prove gates fail closed",
        env: {EXPECTED_CAPTURE_SHA: "${{ github.event.pull_request.head.sha }}"},
        run: "mise exec -- bash scripts/ci/browser-candidate.sh"},
      {name: "Upload raw candidate PNGs for review only",
        uses: actions.uploadArtifact.ref,
        with: {name: "browser-candidate-${{ github.event.pull_request.head.sha }}-${{ github.run_id }}-${{ github.run_attempt }}", path: "tests/e2e/__screenshots__", "retention-days": 7, "if-no-files-found": "error"}},
      {name: "Upload candidate review evidence only",
        uses: actions.uploadArtifact.ref,
        with: {name: "browser-candidate-review-${{ github.event.pull_request.head.sha }}-${{ github.run_id }}-${{ github.run_attempt }}", path: "build/browser-candidate-review", "retention-days": 7, "if-no-files-found": "error"}},
    ]
  }
}
