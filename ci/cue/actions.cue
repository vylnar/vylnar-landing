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
}

// The steps every workflow shares.
commonSteps: {
	checkout: {uses: actions.checkout.ref, with: "persist-credentials": false}
	// Installs the tools in the mise.toml of the repository root (node, pnpm, cue).
	mise: {uses: actions.mise.ref, with: version: "2026.11.14"}
}

timeouts: {
	config: 10
	test:   15
	docker: 30
}

// The CI config check: the committed workflows must be what ci/cue generates. Used by the `config` job.
configStep: {name: "Generated workflows match ci/cue", run: "mise run ci:check"}
