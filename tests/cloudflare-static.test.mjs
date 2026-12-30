import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtemp, mkdir, readFile, writeFile, rm, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { prepareCloudflareStatic } from '../scripts/ci/prepare-cloudflare-static.mjs'

const paths = ['index.html', 'roadmap/index.html', 'docs/index.html', 'docs/privacy/index.html']
async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'vylnar-static-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  for (const path of paths) {
    const content = `<link rel="canonical" href="https://vylnar.app/${path.replace(/index\.html$/, '')}">`
    await mkdir(join(root, path, '..'), { recursive: true })
    await writeFile(join(root, path), content + (path === 'index.html' ?
      '<meta http-equiv="content-security-policy" content="connect-src https://subscriptions.pyrlyn.dev; frame-src https://challenges.cloudflare.com">' +
      '<section id="early-access"><form action="https://subscriptions.pyrlyn.dev/v1/subscriptions" data-url="https://subscriptions.pyrlyn.dev/v1/subscriptions"><input type="email"><div id="turnstile-widget"></div></form></section>' : ''))
  }
  return root
}

test('deploy metadata preserves the static HTML and is idempotent', async t => {
  const root = await fixture(t)
  const original = await Promise.all(paths.map(path => readFile(join(root, path))))
  await prepareCloudflareStatic(root)
  await prepareCloudflareStatic(root)
  assert.deepEqual(await Promise.all(paths.map(path => readFile(join(root, path)))), original)
  assert.equal(await readFile(join(root, 'healthz'), 'utf8'), 'ok\n')
  const headers = await readFile(join(root, '_headers'), 'utf8')
  const nginx = await readFile(new URL('../docker/static/security-headers.conf', import.meta.url), 'utf8')
  for (const [, name, value] of nginx.matchAll(/^add_header (\S+) "(.*)" always;$/gm)) {
    assert.ok(headers.includes(`  ${name}: ${value}\n`), name)
  }
  assert.match(headers, /\/_assets\/\*\n  ! Cache-Control\n  Cache-Control: public, max-age=31536000, immutable/)
  assert.match(headers, /https:\/\/:version\.:subdomain\.workers\.dev\/\*\n  X-Robots-Tag: noindex/)
})

test('rejects an incomplete build, changed canonical and unexpected signup', async t => {
  const root = await fixture(t)
  await rm(join(root, 'docs/privacy/index.html'))
  await assert.rejects(prepareCloudflareStatic(root), /ENOENT/)
  await writeFile(join(root, 'docs/privacy/index.html'), '<link rel="canonical" href="https://vylnar.com/docs/privacy/">')
  await assert.rejects(prepareCloudflareStatic(root), /canonical/)
  await writeFile(join(root, 'docs/privacy/index.html'), '<link rel="canonical" href="https://vylnar.app/docs/privacy/"><input type="email">')
  await assert.rejects(prepareCloudflareStatic(root), /signup/)
  await assert.rejects(readFile(join(root, '_headers')), /ENOENT/)
})

test('rejects a disabled or misdirected signup build', async t => {
  const root = await fixture(t)
  const index = join(root, 'index.html')
  const original = await readFile(index, 'utf8')
  await writeFile(index, '<link rel="canonical" href="https://vylnar.app/">')
  await assert.rejects(prepareCloudflareStatic(root), /Enabled signup form/)
  await writeFile(index, original.replaceAll('https://subscriptions.pyrlyn.dev/v1/subscriptions', 'https://api.vylnar.app/v1/early-access'))
  await assert.rejects(prepareCloudflareStatic(root), /unexpected endpoint/)
  await assert.rejects(readFile(join(root, '_headers')), /ENOENT/)
})

test('refuses to replace an existing metadata file or symlink', async t => {
  const root = await fixture(t)
  await writeFile(join(root, 'healthz'), 'unrelated')
  await assert.rejects(prepareCloudflareStatic(root), /existing deploy metadata/)
  assert.equal(await readFile(join(root, 'healthz'), 'utf8'), 'unrelated')
  await assert.rejects(readFile(join(root, '_headers')), /ENOENT/)
  await rm(join(root, 'healthz'))
  await symlink(join(root, 'index.html'), join(root, '_headers'))
  await assert.rejects(prepareCloudflareStatic(root), /existing deploy metadata/)
})
