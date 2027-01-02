// .github/workflows/cloudflare-static.yml is generated with mise run ci:gen; do not edit the YAML.
package ci

import "cue.dev/x/githubactions"

workflows: "cloudflare-static": githubactions.#Workflow & {
	name: "cloudflare-static"
	// Manual only. A dispatch from any branch other than main is intentionally skipped.
	on: workflow_dispatch: inputs: mode: {
		description: "Preview uploads a version only; production deploys to the preprovisioned Worker. Never changes DNS."
		type: "choice"
		required: true
		default: "preview"
		options: ["preview", "production"]
	}
	permissions: contents: "read"
	concurrency: {
		group: "cloudflare-static-${{ github.repository }}"
		"cancel-in-progress": false
	}
	jobs: {
		build: {
			name: "verify and package static site"
			if: "github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main'"
			"runs-on": "ubuntu-24.04"
			container: rendererContainer
			"timeout-minutes": 25
			outputs: {
				static_artifact_id: "${{ steps.site.outputs.artifact-id }}"
				proof_artifact_id: "${{ steps.proof.outputs.artifact-id }}"
			}
			env: {
				VYLNAR_DEPLOY_TARGET: "cloudflare"
				GA_MEASUREMENT_ID: "off"
				POSTHOG_KEY: ""
				PUBLIC_EARLY_ACCESS_ENABLED: "false"
				PUBLIC_EARLY_ACCESS_URL: "https://subscriptions.pyrlyn.dev/v1/subscriptions"
			}
			steps: [
				commonSteps.checkout,
				commonSteps.mise,
				rendererGitTrust,
				rendererConfigStep,
				predeployStep,
				{name: "Promote the exact tested signup artifact for upload", run: "mv build/site build/default-site && mv build/signup-preview build/site && mise exec -- pnpm exec landing-kit verify --dir build/site --manifest build/landing-proof.json --commit \"$GITHUB_SHA\""},
				{
					id: "proof"
					name: "Upload exact signup artifact manifest"
					uses: actions.uploadArtifact.ref
					with: {name: "landing-proof-${{ github.sha }}-${{ github.run_id }}-${{ github.run_attempt }}", path: "build/landing-proof.json", "retention-days": 1, "if-no-files-found": "error"}
				},
				{
					id: "site"
					name: "Upload static site from this run"
					uses: actions.uploadArtifact.ref
					with: {
						name: "static-site-${{ github.sha }}-${{ github.run_id }}-${{ github.run_attempt }}"
						path: "build/site"
						"retention-days": 1
						"if-no-files-found": "error"
					}
				},
			]
		}
		deploy: {
			name: "upload preview or deploy static Worker"
			if: "github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main'"
			needs: ["build"]
			permissions: actions: "read"
			uses: actions.cloudflareStatic.ref
			with: {
				worker_name: "${{ vars.CLOUDFLARE_WORKER_NAME }}"
				account_id: "${{ vars.CLOUDFLARE_ACCOUNT_ID }}"
				mode: "${{ inputs.mode }}"
				require_landing_proof: true
				static_artifact_id: "${{ needs.build.outputs.static_artifact_id }}"
				proof_artifact_id: "${{ needs.build.outputs.proof_artifact_id }}"
			}
			secrets: cloudflare_api_token: "${{ secrets.CLOUDFLARE_STATIC_API_TOKEN }}"
		}
	}
}
