# Landing v2

Design: page 30 of the Vylnar Figma file. The frames are 1440 × 2160.

| Frame | Light | Dark |
| --- | --- | --- |
| Landing | [798:2508](https://www.figma.com/design/QOdMzmTjPDfrdfhiTwMfNJ/?node-id=798-2508) | [798:2041](https://www.figma.com/design/QOdMzmTjPDfrdfhiTwMfNJ/?node-id=798-2041) |
| Verification dialog | [798:3473](https://www.figma.com/design/QOdMzmTjPDfrdfhiTwMfNJ/?node-id=798-3473) | [798:2976](https://www.figma.com/design/QOdMzmTjPDfrdfhiTwMfNJ/?node-id=798-2976) |

Components are in section [790:337](https://www.figma.com/design/QOdMzmTjPDfrdfhiTwMfNJ/?node-id=790-337). The frames `772:*` on the same page are an older version.

## From Figma to code

- The variable collection "Vylnar Landing v2 / Theme" and the "Landing v2/*" text styles are `src/tokens.css`. The font is
  Reddit Sans, self-hosted.
- `--u` is one design pixel: it is 1 px at 1440 and scales with the page width, so the desktop composition keeps its proportions.
- The artwork layers in `src/assets/landing/` (backdrop, stack, keyboard, run bar, core, planes) were exported at 2x from the
  design, without the text that the page renders itself. `src/art.ts` encodes them at build time.
- The section heading and the core diagram are in a different order in the two themes. The HTML order is the same; CSS places them.

## Breakpoints

The design covers 1440 only. From 1280 the desktop composition scales. Below 1280 the panel, the diagram and the scene
stack; below 1024 the navigation moves into the menu; below 768 everything is one column.

## Differences from the design

| Difference | Reason |
| --- | --- |
| The dialog has a consent checkbox with a Privacy link and is about 85 px taller | The early access API accepts a request only with explicit consent |
| The footer has Docs, Privacy and the theme switch | The site already had them and the design has no place for them |
| A status line under the form | Results and errors of the request need a visible, announced place |
| A Coming Soon variant of the panel and the header button | The default build ships with collection off |
| The light primary button gradient is slightly darker | White text on the design colors is below WCAG AA contrast |
| The full roadmap and the Basic and Pro plans are on `/roadmap/` | The new landing has no such sections; both closing links lead there |

## Screenshots

`landing-v2/` holds captures of the implemented page at 1440 and 390 px in both themes (2026-12-28).
