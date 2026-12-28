// Static performance budget of the built site (build/site, run after `pnpm run build`).
import assert from 'node:assert/strict'
import test from 'node:test'
import { readdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'

const site = 'build/site'
// Budgets in bytes. The page was 3.1 MB with two unoptimized PNG skies; keep it far below that.
const MAX_IMAGE_BYTES = 80_000
// /roadmap/ inlines all 131 entries and its CSS and is the largest page.
const MAX_HTML_BYTES = 160_000
const MAX_FONT_BYTES = 100_000

async function walk(dir) {
  const out = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...await walk(path))
    else out.push(path)
  }
  return out
}
const files = await walk(site)
const index = await readFile(join(site, 'index.html'), 'utf8')

test('no unoptimized raster images are shipped', async () => {
  // The fixed favicon PNGs (pinned by tests/favicon.test.mjs) are the only raster files allowed.
  const favicons = /^build\/site\/(apple-touch-icon|favicon-\d+x\d+)\.png$/
  const raster = files.filter(f => /\.(png|jpe?g|gif|bmp)$/i.test(f) && !favicons.test(f))
  assert.deepEqual(raster, [])
  for (const file of files.filter(f => /\.(avif|webp)$/.test(f))) {
    assert.ok((await stat(file)).size <= MAX_IMAGE_BYTES, file)
  }
})

test('assets are content-hashed and referenced by their hashed names', () => {
  const assets = files.filter(f => f.includes('/_assets/'))
  assert.ok(assets.length > 0)
  for (const file of assets) assert.match(file, /\.[\w-]{6,}\.(woff2|avif|webp|css|js)$|\.[\w-]{6,}_[\w-]+\.(avif|webp)$|\.[\w-]{6,}\.js\.gz$/, file)
  assert.doesNotMatch(index, /\/(light|dark)\.png/)
  assert.match(index, /<link rel="preload" as="font" type="font\/woff2" href="\/_assets\/reddit-sans-latin-wght-normal\.[\w-]+\.woff2" crossorigin>/)
  assert.match(index, /<link rel="preload" as="image" type="image\/avif" href="\/_assets\/backdrop-dark\.[^"]+"[^>]*prefers-color-scheme: dark/)
})

test('critical CSS is inline, fonts swap, nothing blocks rendering', () => {
  assert.doesNotMatch(index, /<link rel="stylesheet"/)
  assert.match(index, /<style>[^<]*@font-face/)
  const faces = index.match(/@font-face\{[^}]*\}/g) ?? []
  assert.ok(faces.length > 0)
  for (const face of faces) assert.match(face, /font-display:swap/)
})

test('pages stay within the HTML budget', async () => {
  for (const file of files.filter(f => f.endsWith('.html'))) assert.ok((await stat(file)).size <= MAX_HTML_BYTES, file)
})

test('no third-party origins are contacted', () => {
  // Loaded resources only: plain links (the canonical URL, the Pyrlyn credit) are not requests.
  const loaded = [...index.matchAll(/<(?:script|img|iframe|source|link(?![^>]*rel="canonical"))\b[^>]*\b(?:src|href)="(?:https?:)?\/\/[^"]+"/g)]
  assert.deepEqual(loaded.map(m => m[0]), [])
  assert.doesNotMatch(index, /url\(https?:/)
})

test('every compressible file has a smaller gzip sibling that round-trips', async () => {
  const sources = files.filter(f => /\.(html|css|js|svg)$/.test(f) && !f.endsWith('.gz'))
  for (const file of sources) {
    const raw = await readFile(file)
    if (raw.length < 256) continue
    const gz = await readFile(file + '.gz')
    assert.ok(gz.length < raw.length, file)
    assert.deepEqual(gunzipSync(gz), raw, file)
  }
})

test('fonts stay small', async () => {
  for (const file of files.filter(f => f.endsWith('.woff2'))) assert.ok((await stat(file)).size <= MAX_FONT_BYTES, file)
})
