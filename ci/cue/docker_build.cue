// .github/workflows/docker-build.yml is generated from this file with `mise run ci:gen`; never edit the YAML by hand.
package ci

import (
	"strings"
	"cue.dev/x/githubactions"
)

// Public build arguments of the production image (never secrets). They match the production build documented in
// Keep analytics off until separate privacy/consent approval; retain the API endpoint contract.
_buildArgs: [
	"--build-arg GA_MEASUREMENT_ID=off",
	"--build-arg POSTHOG_KEY=",
	"--build-arg PUBLIC_EARLY_ACCESS_URL=https://subscriptions.pyrlyn.dev/v1/subscriptions",
]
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
		workflow_call:     null
		workflow_dispatch: null
	}
	permissions: contents: "read"
	// In a call `github.workflow` names the caller, so the fixed prefix keeps this group apart from the caller's.
	concurrency: {
		group:                "docker-build-${{ github.workflow }}-${{ github.ref }}"
		"cancel-in-progress": true
	}
	jobs: docker: {
		name:              "docker (vylnar-landing)"
		"runs-on":         "ubuntu-latest"
		"timeout-minutes": timeouts.docker
		steps: [
			commonSteps.checkout,
			{
				name: "Build the vylnar-landing image (linux/amd64)"
				run:  "docker build --platform linux/amd64 \(strings.Join(_buildArgs, " ")) -t \(_imageTag) ."
			},
			{
				name: "Check the image (non-root, health check, site files)"
				run: """
					test "$(docker image inspect --format '{{.Config.User}}' \(_imageTag))" = "101"
					docker run --rm --entrypoint sh \(_imageTag) -c 'test -s /usr/share/nginx/html/index.html && test -s /usr/share/nginx/html/docs/index.html'
					"""
			},
			commonSteps.mise,
			{name: "Build the static site", run: "mise run build"},
			{
				name: "Build the static image"
				run:  "docker build -f docker/static/Dockerfile --build-context conf=docker/static -t vylnar-landing-static build/site"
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
