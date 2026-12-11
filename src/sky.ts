// Build-time sky images: the supplied D artwork (src/assets/sky-*.png, kept as the lossless source) is encoded
// to AVIF and WebP with Astro's image service. Output names carry a content hash, so they are served as immutable.
import { getImage } from 'astro:assets'
import lightSource from './assets/sky-light.png'
import darkSource from './assets/sky-dark.png'

// Hero sky at full size; Design-section sample tiles are small crops of the same art.
const SKY_QUALITY = 80
const THUMB_WIDTH = 640
const THUMB_QUALITY = 80

async function encode(src: ImageMetadata, width: number | undefined, quality: number) {
  const [avif, webp] = await Promise.all(
    (['avif', 'webp'] as const).map(format => getImage({ src, format, quality, ...(width ? { width } : {}) })),
  )
  return { avif: avif.src, webp: webp.src }
}

const imageSet = ({ avif, webp }: { avif: string; webp: string }) =>
  `image-set(url(${avif}) type("image/avif"),url(${webp}) type("image/webp"))`

export async function skyAssets() {
  const [lightSky, darkSky, lightThumb, darkThumb] = await Promise.all([
    encode(lightSource, undefined, SKY_QUALITY),
    encode(darkSource, undefined, SKY_QUALITY),
    encode(lightSource, THUMB_WIDTH, THUMB_QUALITY),
    encode(darkSource, THUMB_WIDTH, THUMB_QUALITY),
  ])
  return {
    lightSky, darkSky,
    css: `:root{--sky-light:${imageSet(lightSky)};--sky-dark:${imageSet(darkSky)};` +
      `--thumb-light:${imageSet(lightThumb)};--thumb-dark:${imageSet(darkThumb)}}`,
  }
}
