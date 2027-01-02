// .github/workflows/test.yml is generated from this file with `mise run ci:gen`; never edit the YAML by hand.
package ci

import "cue.dev/x/githubactions"

workflows: test: githubactions.#Workflow & {
	name: "test"
	// Order: the CI config check and the type-check, then the build and browser tests, then the image. A failed job
	// stops the rest. A pull request starts this once, when opened, updated or marked ready; drafts skip the gate. A `/ci` comment runs it for the last commit (ci_command.cue).
	// Node and pnpm come from mise.toml; no secrets are needed.
	on: {
		push: branches:      ["main"]
		pull_request: types: ["opened", "reopened", "ready_for_review", "synchronize"]
		workflow_dispatch: null
	}
	permissions: contents: "read"
	// A pull request and the manual runs on its branch share a group, so a new run replaces the old one.
	concurrency: {
		group:                "test-${{ github.event_name == 'push' && github.ref || github.event.pull_request.head.label || format('{0}:{1}', github.repository_owner, github.ref_name) }}"
		"cancel-in-progress": true
	}
	jobs: {
		// The committed workflows must be what ci/cue generates.
		config: {
			name:              "config / cue"
			if:                notDraft
			"runs-on":         "ubuntu-24.04"
			"timeout-minutes": timeouts.config
			permissions:       stopPermissions
			steps: [
				commonSteps.checkout,
				commonSteps.mise,
				configStep,
				commonSteps.stopRun,
			]
		}
		typecheck: {
			name:              "typecheck"
			if:                notDraft
			"runs-on":         "ubuntu-24.04"
			"timeout-minutes": timeouts.typecheck
			permissions:       stopPermissions
			steps: [
				commonSteps.checkout,
				commonSteps.mise,
				{name: "Type-check .astro and .ts files", run: "mise run typecheck"},
				commonSteps.stopRun,
			]
		}
		test: {
			name:              "test"
			needs:             ["config", "typecheck"]
			"runs-on":         "ubuntu-24.04"
			container: rendererContainer
			"timeout-minutes": timeouts.test
			env: {
				GA_MEASUREMENT_ID: "off"
				POSTHOG_KEY: ""
				PUBLIC_EARLY_ACCESS_ENABLED: "false"
				PUBLIC_EARLY_ACCESS_URL: "https://subscriptions.pyrlyn.dev/v1/subscriptions"
			}
			outputs: {
				static_artifact_id: "${{ steps.site.outputs.artifact-id }}"
				proof_artifact_id: "${{ steps.proof.outputs.artifact-id }}"
			}
			steps: [
				commonSteps.checkout,
				commonSteps.mise,
				rendererGitTrust,
				predeployStep,
				verifiedDefaultSiteUpload & {if: "github.event_name != 'push'", id: "site"},
				verifiedDefaultProofUpload & {if: "github.event_name != 'push'", id: "proof"},
			]
		}
		// On push to main docker-build.yml starts by itself, so that the infra deploy finds the archive in its run.
		docker: {
			name:  "docker"
			needs: ["test"]
			if:    "github.event_name != 'push'"
			uses:  "./.github/workflows/docker-build.yml"
			with: {
				verified_artifact: true
				static_artifact_id: "${{ needs.test.outputs.static_artifact_id }}"
				proof_artifact_id: "${{ needs.test.outputs.proof_artifact_id }}"
			}
		}
		// GitHub does not count a manual run on the pull request, so its result is copied to the commit.
		"manual-result": {
			name:  "manual result"
			needs: ["config", "typecheck", "test", "docker"]
			if:    "always() && github.event_name == 'workflow_dispatch'"
			permissions: statuses: "write"
			uses: actions.ciReport.ref
			with: needs: "${{ toJSON(needs) }}"
		}
	}
}
