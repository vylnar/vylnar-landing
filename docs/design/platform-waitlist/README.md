# Site · Aurora — platform waitlist design handoff

These ten **editable SVG reference frames** are scoped to the early-access section,
not a redesign of the full landing. They use the existing `src/site.css` theme
values; the approved D atmosphere, Glass Ribbon and global navigation stay as
before. The SVGs use text, geometry, paths, named groups and linear gradients,
not a screenshot or embedded bitmap. SVG viewers approximate glass without the
browser's backdrop blur. In Figma keep text as editable text; reconstruct a layer
with the text tool if an SVG import outlines it. These references are not approved
visual regression goldens. The editable Figma board is [25 Site · Platform Waitlist](https://www.figma.com/design/QOdMzmTjPDfrdfhiTwMfNJ/Vylnar-%E2%80%94-macOS-Design?node-id=387-21359), an additive study in the existing design file. This code reconciliation does not modify Figma or the live site.

## Frame set

| Variant | Desktop | Mobile |
| --- | --- | --- |
| All versions Coming Soon (current) | `current-desktop-light.svg`, `current-desktop-dark.svg` | `current-mobile-light.svg`, `current-mobile-dark.svg` |
| After separately approved macOS release (**design reference only**) | `after-macos-release-desktop-light.svg`, `after-macos-release-desktop-dark.svg` | `after-macos-release-mobile-light.svg`, `after-macos-release-mobile-dark.svg` |
| Interaction states | `component-states-light.svg`, `component-states-dark.svg` | Same components, responsive width |

The images saying **Released** represent a hypothetical future variant, not a
current release or publication decision. The committed platform data is all
Coming Soon. No download URL or release artifact is invented.

## Figma layer recipe

Continue design work on the linked component study (or reuse the existing
approved landing section after verifying its current node and version; do not
overwrite unrelated layers). Import the references or build the components with
existing Site/Theme and Size variables.
Reuse existing text styles and components; aliases below are CSS token bindings,
not mandates to create a second independent Figma library. Keep the approved
full-page atmosphere and other sections unchanged.

- `Site/Preview/PlatformWaitlist`: vertical Auto Layout, padding clamp 24–76 px,
  radius 20, glass effect/border; desktop 1360 px maximum; mobile 390 px reference
  and fit at 320 px. At desktop use two fill-width groups with approximately 7%
  gap; stack vertically with 38 px gap below 950 px. Desktop section width is
  `min(89%, 1360px)` in the browser; mobile SVG includes its 21 px outer gutters.
  - `Copy`: eyebrow Coming Soon, heading Get Early Access, concise status copy.
  - `PlatformAvailability`: vertical Auto Layout, gap 10 px. Three
    `PlatformCard` instances, independent status variant Coming Soon / Released;
    use status text (not color alone), horizontal Auto Layout, wrap when needed,
    padding 13×16, radius 12, field fill, rim stroke. These cards are informative,
    not fake download buttons. macOS may say “Coming soon · first”.
  - `EarlyAccessForm`: email label and field, `PlatformSelection` group with
    legend and hint, native checkbox rows (20 px control, at least 44 px target),
    consent checkbox with exact v2 wording, primary action + Privacy link, live
    status region. Use width fill and content-driven height. Show checkbox rows
    only for upcoming platforms, with a checked/unchecked/focused/disabled variant.
  - `Status`: default empty, validation, sending, success (202 only), error/retry.
    Reserve status height to reduce layout movement; use semantic text and live
    announcement rather than decorative color-only feedback.

| Token | Light | Dark |
| --- | --- | --- |
| `--base` | `#e9edff` | `#080e24` |
| `--ink` | `#101537` | `#f8faff` |
| `--copy` | `#2a3864` | `#dee8ff` |
| `--accent` | `#4938ac` | `#92ecff` |
| `--rim` | `#ffffffec` | `#9adfff73` |
| `--inner` | `#fff6` | `#b9d6ff20` |
| `--field` | `#ffffffab` | `#0c142cdb` |
| `--focus` | `#5234b5` | `#7df9ff` |
| `--glass` | 130° `#ffffff93` → `#c7d9ff65` | 130° `#2c506c95` → `#131c39b0` |
| Primary | 155° `#7056d2` → `#392aab`, white text | 110° `#75f2ec` → `#95befe` at 52% → `#d39fff`, `#091331` text |

Use the existing glass effect (18 px backdrop blur, 125% saturation) and shadow
from `site.css`, Inter Variable (34–54 px heading, 17–21 px lead, 16 px labels,
13–15 px helper/status text), existing focus ring 3 px with 4 px offset. Respect
system/user appearance; header Light/Dark toggle and local preference remain
unchanged. Keep contrast and tap targets in both themes; the native browser
checkbox rendering is intentionally not pixel-locked to its diagram.

## Prototype transitions and contract

All three cards stay visible, with text status per platform. In the current
configuration macOS is initially checked for continuity; Windows and Linux are
unchecked. The visitor can alternate choices, select both or all, or deselect
macOS and opt into Windows/Linux only. Reject zero choices with native validation;
consent remains separately mandatory. The form is keyboard-operable and without
JavaScript does not transmit anything. While sending, disable inputs and button;
202 resets the form, errors retain all choices and email for a retry. Responses
never promise release availability, newsletter delivery or an account.

After a confirmed public macOS release, change only its status in
`src/lib/platforms.ts` to `released`. macOS stays visible but is no longer an
eligible waitlist choice; neither Windows nor Linux is preselected, and each is
independently selectable. No release artifact or link is implied by the design
reference. The `waitlistState` unit test asserts this transition; no actual release
status changed. Once all editions are released, revisit the CTA instead of
publishing an empty form.

Payload uses exact consent `early-access-v2` and `platforms` array of 1–3 distinct
`macos`, `windows`, `linux`. Consent copy: “I agree to Vylnar storing and
processing my email and selected platforms to manage my early access request.”
Deploy compatible backend + migration first; do not collect real submissions
until the agreed rollout/privacy gates. The existing request-verification step
is included in the same sending state; keep the existing error/retry behavior.
Keep analytics disabled. These original reference vectors do not depict each
request-verification error separately. Final Figma visual approval, Astro build
and browser/axe checks are separate verification gates, not established by
exporting these vectors.
