// .github/workflows/ci-command.yml is generated from this file with `mise run ci:gen`; never edit the YAML by hand.
package ci

import "cue.dev/x/githubactions"

workflows: "ci-command": githubactions.#Workflow & {
	name: "CI command"
	// Comment `/ci`, `run ci` or `запусти ci` on a pull request to run test.yml for its last commit. Needs write access
	// to the repository. GitHub starts this workflow from the default branch. The shared workflow checks the author's
	// access and never runs code of the pull request.
	on: issue_comment: types: ["created"]
	permissions: {}
	// One group per comment, so that a later comment never drops the command.
	concurrency: {
		group:                "ci-command-${{ github.event.comment.id }}"
		"cancel-in-progress": true
	}
	jobs: command: {
		permissions: {
			actions:         "write"
			contents:        "read"
			"pull-requests": "write"
			statuses:        "write"
		}
		uses: actions.ciCommand.ref
		with: workflows: "test.yml"
	}
}
