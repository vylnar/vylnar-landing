// .github/workflows/docker-build.yml is generated from this file with `mise run ci:gen`; never edit the YAML by hand.
package ci

import "cue.dev/x/githubactions"

_imageTag: "vylnar-landing:${GITHUB_SHA::12}"
_tarball:  "vylnar-landing-${GITHUB_SHA::12}-amd64.tar.gz"

workflows: "docker-build": githubactions.#Workflow & {
	name: "docker-build"
	// Builds the vylnar-landing image on push to main and by hand; on pull requests and `/ci` runs test.yml calls it
	// after the tests. The image is NOT pushed to a registry (vylnar-api publishes none either): the infra deploy loads
	// a `docker save` archive. On push to main and on manual runs the archive is attached to the run as an artifact, so
	// the deploy can use the image built from exactly this commit. No secret is used.
	on: {
		push: branches: ["main"]
		workflow_call: inputs: {
			verified_artifact: {type: "boolean", required: false, default: false}
			static_artifact_id: {type: "string", required: false, default: ""}
			proof_artifact_id: {type: "string", required: false, default: ""}
		}
		workflow_dispatch: null
	}
	permissions: contents: "read"
	// In a call `github.workflow` names the caller, so the fixed prefix keeps this group apart from the caller's.
	concurrency: {
		group:                "docker-build-${{ github.workflow }}-${{ github.ref }}"
		"cancel-in-progress": true
	}
	jobs: {
		build: {
			name: "verify exact static site for image packaging"
			if: "!inputs.verified_artifact"
			"runs-on": "ubuntu-24.04"
			container: rendererContainer
			"timeout-minutes": 25
			outputs: {
				static_artifact_id: "${{ steps.site.outputs.artifact-id }}"
				proof_artifact_id: "${{ steps.proof.outputs.artifact-id }}"
			}
			steps: [
				commonSteps.checkout,
				commonSteps.mise,
				rendererGitTrust,
				rendererConfigStep,
				predeployStep,
				verifiedDefaultSiteUpload & {id: "site"},
				verifiedDefaultProofUpload & {id: "proof"},
			]
		}
		docker: {
		name: "docker (vylnar-landing)"
		needs: ["build"]
		if: "always() && ((inputs.verified_artifact && needs.build.result == 'skipped') || (!inputs.verified_artifact && needs.build.result == 'success'))"
		"runs-on": "ubuntu-24.04"
		"timeout-minutes": timeouts.docker
		steps: [
			commonSteps.checkout,
			commonSteps.mise,
			{
				name: "Require exact distinct same-run artifact IDs"
				env: {
					SITE_ID: "${{ inputs.verified_artifact && inputs.static_artifact_id || needs.build.outputs.static_artifact_id }}"
					PROOF_ID: "${{ inputs.verified_artifact && inputs.proof_artifact_id || needs.build.outputs.proof_artifact_id }}"
				}
				run: "set -euo pipefail; [[ \"$SITE_ID\" =~ ^[1-9][0-9]*$ && \"$PROOF_ID\" =~ ^[1-9][0-9]*$ && \"$SITE_ID\" != \"$PROOF_ID\" ]]"
			},
			{name: "Install locked manifest verification tools", run: "mise run install"},
			{
				name: "Download exact tested default site"
				uses: actions.downloadArtifact.ref
				with: {"artifact-ids": "${{ inputs.verified_artifact && inputs.static_artifact_id || needs.build.outputs.static_artifact_id }}", path: "build/site", "digest-mismatch": "error"}
			},
			{
				name: "Download tested default artifact receipt"
				uses: actions.downloadArtifact.ref
				with: {"artifact-ids": "${{ inputs.verified_artifact && inputs.proof_artifact_id || needs.build.outputs.proof_artifact_id }}", path: "build", "digest-mismatch": "error"}
			},
			{name: "Verify the default artifact before packaging", run: "mise exec -- pnpm exec landing-kit verify --dir build/site --manifest build/site.manifest.json --commit \"$GITHUB_SHA\""},
			{
				name: "Package the exact tested default artifact into the production image"
				run: "docker build --platform linux/amd64 -f docker/static/Dockerfile --build-context conf=docker/static -t \(_imageTag) build/site"
			},
			{
				name: "Verify image uid, health and exact embedded site manifest"
				run: """
					set -euo pipefail
					test "$(docker image inspect --format '{{.Config.User}}' \(_imageTag))" = "101"
					cid="$(docker create \(_imageTag))"
					trap 'docker rm -f "$cid" >/dev/null' EXIT
					mkdir "$RUNNER_TEMP/vylnar-image-site"
					docker cp "$cid:/usr/share/nginx/html/." "$RUNNER_TEMP/vylnar-image-site/"
					mise exec -- pnpm exec landing-kit verify --dir "$RUNNER_TEMP/vylnar-image-site" --manifest build/site.manifest.json --commit "$GITHUB_SHA"
					docker start "$cid"
					docker exec "$cid" sh -c 'for i in 1 2 3 4 5; do wget -q -O - http://127.0.0.1:8080/healthz && exit 0; sleep 1; done; exit 1'
					"""
			},
			{
				name: "Save the image archive"
				if:   "github.event_name != 'pull_request'"
				run:  "docker save \(_imageTag) | gzip -n > \(_tarball)"
			},
			{
				name: "Upload the image archive"
				if:   "github.event_name != 'pull_request'"
				uses: actions.uploadArtifact.ref
				with: {
					name:                "vylnar-landing-image"
					path:                "vylnar-landing-*-amd64.tar.gz"
					"retention-days":    14
					"if-no-files-found": "error"
				}
			},
		]
	}
	}
}
