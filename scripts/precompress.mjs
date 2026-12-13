// Writes a gzip sibling (<file>.gz) next to every compressible file of the built site, so nginx can serve it
// with gzip_static instead of compressing on every request. Brotli is applied at the Cloudflare edge: the
// unprivileged nginx base image has no brotli module. Usage: node scripts/precompress.mjs [dir]
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const COMPRESSIBLE = /\.(html|css|js|mjs|json|svg|txt|xml|webmanifest|ico)$/
// Below this size the gzip header and one extra file are not worth it (nginx gzip_min_length matches).
const MIN_BYTES = 256
const MAX_GZIP_LEVEL = 9

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) yield* walk(path)
    else yield path
  }
}

const root = process.argv[2] ?? 'build/site'
let files = 0
let saved = 0
for await (const path of walk(root)) {
  if (!COMPRESSIBLE.test(path)) continue
  const source = await readFile(path)
  if (source.length < MIN_BYTES) continue
  const packed = gzipSync(source, { level: MAX_GZIP_LEVEL })
  // Keep the sibling only when it is really smaller than the original.
  if (packed.length >= source.length) continue
  await writeFile(path + '.gz', packed)
  files += 1
  saved += source.length - packed.length
}
console.log(`precompress: ${files} gzip files in ${root}, ${saved} bytes saved`)
