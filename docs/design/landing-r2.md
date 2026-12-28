# Landing R2 — approved concept and implementation

Superseded on 2026-12-28 by [Landing v2](landing-v2.md). The roadmap copy described here now lives on `/roadmap/`.

The owner approved [the saved R2 Figma design](https://www.figma.com/design/QOdMzmTjPDfrdfhiTwMfNJ/Vylnar-%E2%80%94-macOS-Design?version-id=2431743636686729263&node-id=424-21097) before implementation.

- Desktop: [Light](https://www.figma.com/design/QOdMzmTjPDfrdfhiTwMfNJ/Vylnar-%E2%80%94-macOS-Design?version-id=2431743636686729263&node-id=424-21098), [Dark](https://www.figma.com/design/QOdMzmTjPDfrdfhiTwMfNJ/Vylnar-%E2%80%94-macOS-Design?version-id=2431743636686729263&node-id=424-22941).
- Mobile: [Light](https://www.figma.com/design/QOdMzmTjPDfrdfhiTwMfNJ/Vylnar-%E2%80%94-macOS-Design?version-id=2431743636686729263&node-id=424-24784), [Dark](https://www.figma.com/design/QOdMzmTjPDfrdfhiTwMfNJ/Vylnar-%E2%80%94-macOS-Design?version-id=2431743636686729263&node-id=424-26475).
- Canonical copy and private traceability: `src/data/landing-r2-content.json`, 131 feature-benefit entries, 25 concepts, seven user-job groups, 90 eligible backlog references and 17 roadmap references. The single catalog is imported by server-side Astro and only approved public fields are rendered; no competitor names, internal references or design states are shipped.
- HTML and vector product studies are illustrative, not screenshots of released functionality. Breakpoints adapt the editorial sections and six illustrative bands; the same component tree and icon geometry render in both appearances. Only paint tokens change.
- Existing D background artwork, approved Glass Ribbon path geometry, Pyrlyn brand assets and links are preserved. The new unframed mark uses the same three vector paths as the existing approved favicon.
- Basic is free forever; Pro is optional and paid. Specific future features and prices are not promised beyond approved entitlement labels. All product roadmap sections remain planned, with research items explicitly identified. No download links, release dates, payment or account creation are introduced.
- The single early-access form is visible in the hero even without JavaScript. The primary desktop CTA and mobile form heading/navigation link focus the visible email field without unnecessary scrolling; footer and Docs anchors return to the same form. Input values survive failed attempts and appearance changes. The original platform-state logic, consent v2 wording, verification, retries, synthetic browser tests and privacy gates remain in place.

This is an implementation candidate for review. Actual screenshot goldens, final visual QA and production rollout remain separate gates.

## Local implementation verification

Typecheck (28 files, zero errors/warnings/hints), static build (12 pages plus sitemap), and all 57 tests passed. The parity test checks identical text, icons and layout at widths 1440, 1511, 1024, 430, 390 and 320 px. Browser captures are 1440 × 13249 (design 1440 × 13068) and 430 × 23085 (design 430 × 23017); native text wrapping, checkbox rendering, responsive artwork crop and illustrative interface details differ from the vector prototype. This is not a pixel-perfect claim or a replacement for visual approval.

The runtime catalog resides under the Docker build source tree; the local multi-stage Docker build succeeded, and the final runtime image contains 131 feature IDs without the private source catalog.
