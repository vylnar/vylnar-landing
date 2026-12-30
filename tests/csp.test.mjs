import assert from 'node:assert/strict'
import test from 'node:test'
import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

// The edge may inject exactly Cloudflare's Web Analytics beacon. Other third-party
// scripts (Google Analytics/PostHog etc.) remain blocked; Turnstile is signup-only.
const beaconSources = [
  'https://static.cloudflareinsights.com/beacon.min.js',
  'https://static.cloudflareinsights.com/beacon.min.js/',
]

async function pages(dir) {
  const out = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...await pages(path))
    else if (entry.name.endsWith('.html')) out.push(path)
  }
  return out
}

function policyOf(html) {
  const match = html.match(/<meta http-equiv="content-security-policy" content="([^"]+)"/)
  assert.ok(match, 'page has a CSP meta tag')
  const directives = new Map()
  for (const part of match[1].split(';')) {
    const [name, ...values] = part.trim().split(/\s+/)
    if (name) directives.set(name, values)
  }
  return { directives, index: match.index }
}

function assertScriptSources(script, enabled, file) {
  const expected = ["'self'", ...beaconSources, ...(enabled ? ['https://challenges.cloudflare.com'] : [])]
  // Exact allowlist: no entire-host exception, wildcard, unsafe-inline or unsafe-eval.
  assert.deepEqual(script.filter(source => !/^'sha256-[A-Za-z0-9+/=]+'$/.test(source)), expected, file)
}

test('every default page permits only self, hashes and Cloudflare beacon paths', async () => {
  const files = await pages('build/site')
  assert.ok(files.length > 0)
  for (const file of files) {
    const html = await readFile(file, 'utf8')
    const { directives, index } = policyOf(html)
    // Only a same-origin external script may come before the policy; every inline script follows it.
    for (const match of html.matchAll(/<script\b[^>]*>/g)) {
      if (match.index > index) break
      assert.match(match[0], /\bsrc="\/[^/"][^"]*"/, `${file}: script before the CSP must be a same-origin file`)
    }
    assert.deepEqual(directives.get('default-src'), ["'self'"], file)
    assert.deepEqual(directives.get('object-src'), ["'none'"], file)
    const script = directives.get('script-src') ?? []
    assertScriptSources(script, false, file)
    assert.deepEqual(directives.get('connect-src'), ["'self'"], file)
    assert.equal(directives.has('frame-src'), false, file)
    assert.ok(![...directives.values()].flat().includes('https://challenges.cloudflare.com'), file)
    assert.ok(![...directives.values()].flat().includes('https://subscriptions.pyrlyn.dev'), file)
  }
})

test('every inline script on a page is admitted by its hash', async () => {
  for (const file of [...await pages('build/site'), ...await pages('build/signup-preview')]) {
    const html = await readFile(file, 'utf8')
    const script = policyOf(html).directives.get('script-src') ?? []
    for (const match of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)) {
      const hash = `'sha256-${createHash('sha256').update(match[1]).digest('base64')}'`
      assert.ok(script.includes(hash), `${file}: inline script without a CSP hash`)
    }
  }
})


test('every signup page permits only exact API and Turnstile in addition to the beacon', async () => {
  const files = await pages('build/signup-preview')
  assert.ok(files.length > 0)
  for (const file of files) {
    const html = await readFile(file, 'utf8')
    const {directives} = policyOf(html)
    assert.deepEqual(directives.get('connect-src'), ["'self'", 'https://subscriptions.pyrlyn.dev'], file)
    assert.deepEqual(directives.get('frame-src'), ['https://challenges.cloudflare.com'], file)
    assertScriptSources(directives.get('script-src') ?? [], true, file)
    assert.ok(!html.includes('<script src="https://challenges.cloudflare.com'), 'official widget is loaded lazily by the local script')
  }
  const html = await readFile('build/signup-preview/index.html', 'utf8')
  assert.ok(html.includes('https://subscriptions.pyrlyn.dev/v1/subscriptions'))
})
