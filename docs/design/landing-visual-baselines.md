# Landing visual baselines

The versioned PNGs are the exact raw screenshots from the isolated review-only
[GitHub Actions capture run 53230178915](https://github.com/vylnar/vylnar-landing/actions/runs/53230178915),
at commit `7c2c80d13f28e5d53f1c39856bb3c03749db71d9`, attempt 1, job `164841191906`.
The pinned Linux/amd64 Playwright 1.66.1 Noble renderer used Chromium
161.0.8219.4. The functional/axe suite passed 72/72; all 16 expected visual
captures and ordinary immutable comparisons passed twice after capture.
Missing/changed baselines and mutated static artifact were rejected; restored
baselines and static artifact manifests verified again. This review run was not
and is not a deploy authorization.

All 16 PNGs were independently byte-verified against the original capture
manifest and visually reviewed for the current design: desktop and mobile,
both themes, closed and enabled signup, four mobile menus and four synthetic
verification dialogs. Actual product source, assets and documented design
references are unchanged from main `cb59f3e688a86eb3e390883007109afb70cac293`.
The prior `landing-v2/` screenshots and `landing-v2.md` design mapping were
also reviewed. The existing dark desktop signup platform-chip wrapping at
1440px differs from the older one-row reference, but no content or controls
are clipped; this aesthetic difference is recorded, not silently redesigned.
The dialog uses a synthetic CAPTCHA fixture, not real verification or signup.

Artifact 18437373477 (11,504,666 byte ZIP; SHA-256
`d960e79a28f40fa25401980f641211e5fb1764b1de6dbc1d00f02b0382b281a6`) and review
artifact 18438346739 (10,678 byte ZIP; SHA-256
`4d635646f01e2a83fbd20f18df80985014cf4969ea4fa713f21158ac51a8467e`)
were downloaded from the exact same repository/run/attempt/commit, independently
verified before reading. Screenshot dimensions and individual SHA-256 values
are preserved in `tests/e2e/visual-baseline-provenance.json`. The versioned
images are raw PNGs, not resized review sheets or old design exports.

Normal visual tests use `--update-snapshots=none`; an intentional change must
be reviewed separately on the same pinned renderer and update the baseline
provenance along with the raw images. Neither this documentation nor the
capture manifests are the deploy proof: every deploy gate builds, tests and
verifies its own exact bytes and commit before issuing a fresh receipt.
