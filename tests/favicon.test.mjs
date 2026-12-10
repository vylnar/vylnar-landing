import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'

// Exact owner-approved Glass Ribbon favicon archive, not regenerated artwork.
const manifest = {
  'apple-touch-icon.png': '5413e5d749fcb1a63b7472bb992c98b4b74790e28a1756aaf8ef4bab8919ad83',
  'favicon-16x16.png': '6341d3b6a1f58d49f2f104db9386d27b10b45e56697092defa6e77846d2c2acb',
  'favicon-32x32.png': '590be361131a2852e9d009eb4f15bbf35200f16577195a154e058d829886a8b0',
  'favicon-48x48.png': '88bbf4368ada6799ad67da6e5d99f5f62a6dc060cd33ad199e4a3e292b1157d8',
  'favicon.ico': '635dbda5032a7badc3dba08c73a53c7db21826e0a0aba283440349a92fe8e065',
  'favicon.svg': 'aea3776c5f45dbf1a05a55a9ddb1a8678d8655ed8b30264ca698bca98854e959',
}
const sizes = { 'apple-touch-icon.png': 180, 'favicon-16x16.png': 16, 'favicon-32x32.png': 32, 'favicon-48x48.png': 48 }
const pngSignature = Buffer.from([137,80,78,71,13,10,26,10])

test('approved favicon bytes and PNG dimensions are preserved', async () => {
  for (const [name, sha] of Object.entries(manifest)) {
    const bytes = await readFile('public/' + name)
    assert.equal(createHash('sha256').update(bytes).digest('hex'), sha, name)
    if (sizes[name]) {
      assert.deepEqual(bytes.subarray(0, 8), pngSignature)
      assert.equal(bytes.readUInt32BE(16), sizes[name])
      assert.equal(bytes.readUInt32BE(20), sizes[name])
    }
  }
})

test('ICO contains the exact 16, 32 and 48 pixel PNG entries', async () => {
  const ico = await readFile('public/favicon.ico')
  assert.equal(ico.readUInt16LE(0), 0)
  assert.equal(ico.readUInt16LE(2), 1)
  assert.equal(ico.readUInt16LE(4), 3)
  for (const [index, size] of [16,32,48].entries()) {
    const at = 6 + index * 16
    assert.equal(ico[at], size)
    assert.equal(ico[at + 1], size)
    const length = ico.readUInt32LE(at + 8)
    const offset = ico.readUInt32LE(at + 12)
    assert.ok(offset >= 54 && offset + length <= ico.length)
    const png = ico.subarray(offset, offset + length)
    assert.deepEqual(png.subarray(0, 8), pngSignature)
    assert.equal(png.readUInt32BE(16), size)
    assert.equal(png.readUInt32BE(20), size)
  }
})
