// Build-time landing artwork. The layers in src/assets/landing/ are exported from the approved Figma components
// (docs/design/landing-v2.md) at 2x; Astro's image service encodes them to AVIF and WebP. Output names carry a
// content hash, so they are served as immutable.
import { getImage } from 'astro:assets'

const files = import.meta.glob<ImageMetadata>('./assets/landing/*.webp', { eager: true, import: 'default' })

const layers = ['backdrop', 'stack', 'keyboard', 'run-bar', 'core', 'planes'] as const
const themes = ['light', 'dark'] as const
type Theme = typeof themes[number]

// The backdrop is large and smooth; the other layers are transparent, and WebP needs a smaller size to fit the budget.
const quality = (layer: string) => layer === 'backdrop' ? { avif: 72, webp: 80, webpScale: 1 } : { avif: 55, webp: 60, webpScale: .5 }

async function encode(layer: string, theme: Theme) {
  const src = files[`./assets/landing/${layer}-${theme}.webp`]
  if (!src) throw Error(`Missing landing artwork: ${layer}-${theme}`)
  const { avif, webp, webpScale } = quality(layer)
  const [modern, fallback] = await Promise.all([
    getImage({ src, format: 'avif', quality: avif }),
    getImage({ src, format: 'webp', quality: webp, width: Math.round(src.width * webpScale) }),
  ])
  return { layer, avif: modern.src, webp: fallback.src }
}

/** One `--art-*` variable per layer. They are scoped to the theme, so only the visible appearance is downloaded. */
export async function landingArt() {
  const [light, dark] = await Promise.all(themes.map(theme => Promise.all(layers.map(layer => encode(layer, theme)))))
  const variables = (images: typeof light) => images!.map(({ layer, avif, webp }) =>
    `--art-${layer}:image-set(url(${avif}) type("image/avif"),url(${webp}) type("image/webp"))`).join(';')
  return {
    backdrop: { light: light![0]!.avif, dark: dark![0]!.avif },
    css: `:root{${variables(light)}}:root[data-theme=dark]{${variables(dark)}}`,
  }
}
