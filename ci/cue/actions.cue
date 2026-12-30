package ci

// Third-party actions, pinned to commit SHAs. The tag each SHA points at is in #tag, so a bump changes one
// place and the generated YAML stays reviewable.
#Pin: {
	repo: string
	sha:  =~"^[0-9a-f]{40}$"
	tag:  string
	ref:  "\(repo)@\(sha)"
}

actions: [string]: #Pin
actions: {
	checkout:       {repo: "actions/checkout", sha: "3d3c42e5aac5ba805825da76410c181273ba90b1", tag: "v7.0.1"}
	mise:           {repo: "jdx/mise-action", sha: "3277a0f272901982804abc53abd93520db809be4", tag: "v5.4.0"}
	uploadArtifact: {repo: "actions/upload-artifact", sha: "cf430e030ddbb5b0abf93d22962f4752f3646cd9", tag: "v7.0.2"}
	// Shared parts of pyrlyn/ci: cancel the run, the comment command, copy the result of a manual run.
	stopRun:   {repo: "pyrlyn/ci/.github/actions/stop-run", sha: _ciSha, tag: "pyrlyn/ci#9"}
	ciCommand: {repo: "pyrlyn/ci/.github/workflows/ci-command.yml", sha: _ciSha, tag: "pyrlyn/ci#9"}
	ciReport:  {repo: "pyrlyn/ci/.github/workflows/ci-report.yml", sha: _ciSha, tag: "pyrlyn/ci#9"}
	// Shared manual static deployment workflow, reviewed and merged in pyrlyn/ci#18.
	cloudflareStatic: {repo: "pyrlyn/ci/.github/workflows/cloudflare-static.yml", sha: "5f98af1140ca6843b364d1b9660b3ec9c90c045f", tag: "pyrlyn/ci#18"}
}
_ciSha: "6ef9d2e4bb1b1e1bcd3b33fad962d0de7e29d106"

// The steps every workflow shares.
commonSteps: {
	checkout: {uses: actions.checkout.ref, with: "persist-credentials": false}
	// Installs the tools in the mise.toml of the repository root (node, pnpm, cue).
	mise: {uses: actions.mise.ref, with: version: "2026.11.14"}
	// Last step of a job with other jobs beside it: a failure cancels the rest of the run.
	stopRun: {if: "failure()", uses: actions.stopRun.ref}
}

timeouts: {
	config:    10
	typecheck: 10
	test:      15
	docker:    30
}

// First-stage jobs do not run for draft pull requests; the later stages are then skipped through `needs`.
notDraft: "github.event_name != 'pull_request' || !github.event.pull_request.draft"

// A job-level permissions block replaces the one of the workflow. `actions: write` lets commonSteps.stopRun cancel.
stopPermissions: {contents: "read", actions: "write"}

// The CI config check: the committed workflows must be what ci/cue generates. Used by the `config` job.
configStep: {name: "Generated workflows match ci/cue", run: "mise run ci:check"}
