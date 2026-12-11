---
status: in progress
priority: P0
complexity: 4
readiness: 90%
agent: OpenAI / GPT
---

# T1. Implement the approved R2 landing

Match the approved desktop and mobile Figma frames with a single semantic Astro layout and shared appearance tokens. Show every approved roadmap feature and benefit without implying a release. Make Basic free forever prominent, and preserve the optional paid Pro distinction.

## Execution plan

- Use the approved catalog as the source of public copy and retain its coverage evidence separately.
- Compose the hero, inline early-access form, responsive product-concept illustrations, roadmap groups and plan section. Reuse Astro, current vector icons and brand assets. Only appearance paint differs between themes.
- Preserve the existing signup transport, consent, verification, retries, privacy and SEO, and retain navigation and docs.
- Verify type checking, the static build, content IDs, theme geometry and visible-text/icon parity, both layouts, keyboard flow and accessibility, and intercepted local signup tests.
- Open a separate PR after the local suite passes; no deployment or release.

## Verification

Local typecheck and build passed. All 57 tests passed, with no failures or skips. The local multi-stage Docker build passed. Hosted PR checks and reviewer confirmation are outstanding.
