import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile, readdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join, relative } from 'node:path'

const root = 'tests/e2e/__screenshots__'
test('reviewed baseline provenance covers the exact 16 raw PNG files', async () => {
  const manifest = JSON.parse(await readFile('tests/e2e/visual-baseline-provenance.json', 'utf8'))
  assert.equal(manifest.schemaVersion, 1)
  assert.match(manifest.sourceCommit, /^[a-f0-9]{40}$/)
  assert.equal(manifest.renderer, 'pw-1.66.1-noble-amd64-6e4815b5')
  assert.equal(manifest.browserVersion, '161.0.8219.4')
  const expected = []
  for (const variant of ['closed', 'signup']) for (const project of ['desktop-light', 'desktop-dark', 'mobile-light', 'mobile-dark']) {
    const base = `${manifest.renderer}/linux-x64/${variant}/${project}/landing.visual.spec.mjs/`
    expected.push(base + 'landing.png')
    if (project.startsWith('mobile-')) expected.push(base + 'nav.png')
    if (variant === 'signup') expected.push(base + 'dialog.png')
  }
  const files = []
  async function scan(dir) {
    for (const item of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, item.name)
      if (item.isDirectory()) await scan(path)
      else { assert.ok(item.isFile(), path); files.push(relative(root, path)) }
    }
  }
  await scan(root)
  assert.deepEqual(files.sort(), expected.sort())
  assert.deepEqual(manifest.files.map(f => f.file).sort(), expected)
  for (const entry of manifest.files) {
    const bytes = await readFile(join(root, entry.file))
    assert.ok(bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])), entry.file)
    assert.equal(bytes.length, entry.bytes, entry.file)
    assert.equal(createHash('sha256').update(bytes).digest('hex'), entry.sha256, entry.file)
    assert.equal(bytes.readUInt32BE(16), entry.width, entry.file)
    assert.equal(bytes.readUInt32BE(20), entry.height, entry.file)
  }
})
