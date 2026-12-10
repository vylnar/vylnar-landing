// .github/workflows/test.yml is generated from this file with `mise run ci:gen`; never edit the YAML by hand.
package ci

import "cue.dev/x/githubactions"

workflows: test: githubactions.#Workflow & {
	name: "test"
	// Type-check, unit and browser tests and build, on push to main, on pull requests and by hand.
	// Node and pnpm come from mise.toml; no secrets are needed.
	on: {
		push: branches: ["main"]
		pull_request:      null
		workflow_dispatch: null
	}
	permissions: contents: "read"
	concurrency: {
		group:                "${{ github.workflow }}-${{ github.ref }}"
		"cancel-in-progress": true
	}
	jobs: {
		// The committed workflows must be what ci/cue generates.
		config: {
			name:              "config / cue"
			"runs-on":         "ubuntu-latest"
			"timeout-minutes": timeouts.config
			steps: [
				commonSteps.checkout,
				commonSteps.mise,
				configStep,
			]
		}
		test: {
			name:              "test"
			"runs-on":         "ubuntu-latest"
			"timeout-minutes": timeouts.test
			steps: [
				commonSteps.checkout,
				commonSteps.mise,
				{name: "Type-check, build and test", run: "mise run ci"},
			]
		}
	}
}
