# Pyrlyn developer endorsement

[Shared decision, draft #17](https://github.com/vylnar/vylnar-spec/pull/17)
and [editable Figma board](https://www.figma.com/design/QOdMzmTjPDfrdfhiTwMfNJ/Vylnar-%E2%80%94-macOS-Design?node-id=388-157727),
named version `2431522283199182795`. The saved reference covers six editable
states and ten text hyperlinks (verified by design task); final visual golden
acceptance remains open.

The original static light/dark marks copied locally in `public/brand/` are
from [the official Pyrlyn brand revision](https://github.com/pyrlyn/brand/tree/f78bf8a2d1bf27820e44effdabd6ca2434005003/logo/pyrlyn).
Theme selection uses the site's actual appearance; visible text is the link's
accessible name and the decorative images have empty alt text. The ordinary
HTML anchors target `https://pyrlyn.dev/` in header and footer, independent of
JavaScript. Product branding, canonical/SEO identity and signup flow remain
unchanged. This adds no analytics or external resources on render.

Acceptance: exact asset blobs, both themes at 320/390/768/1511 widths, live
theme switch, keyboard focus, no-JS static links and a synthetic, intercepted
link activation are tested in `tests/pyrlyn-credit.test.mjs`. Existing
navigation, CSP, analytics-off, signup and WCAG regression remain unchanged
apart from accepting the one verified external credit URL, which is never
requested by local navigation checks. No deployment is part of this change.
