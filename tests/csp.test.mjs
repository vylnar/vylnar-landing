import assert from 'node:assert/strict'
import test from 'node:test'
import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

// Every built page carries a hash-based CSP that admits only this origin's scripts, so an analytics
// loader (googletagmanager.com, posthog.com) cannot run even if a bootstrap is rendered by mistake.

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

test('every page has a CSP before its first script that allows no third-party script', async () => {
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
    assert.ok(script.includes("'self'"), file)
    for (const source of script) {
      assert.ok(source === "'self'" || /^'sha256-[A-Za-z0-9+/=]+'$/.test(source), `${file}: unexpected script source ${source}`)
    }
    assert.ok(!script.includes("'unsafe-inline'") && !script.includes("'unsafe-eval'"), file)
    const connect = directives.get('connect-src') ?? []
    assert.ok(!connect.some((source) => /googletagmanager|google-analytics|posthog/.test(source)), file)
  }
})

test('every inline script on a page is admitted by its hash', async () => {
  for (const file of await pages('build/site')) {
    const html = await readFile(file, 'utf8')
    const script = policyOf(html).directives.get('script-src') ?? []
    for (const match of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)) {
      const hash = `'sha256-${createHash('sha256').update(match[1]).digest('base64')}'`
      assert.ok(script.includes(hash), `${file}: inline script without a CSP hash`)
    }
  }
})


test('only signup preview permits exact API and official Turnstile script/frame', async () => {
  const html = await readFile('build/signup-preview/index.html', 'utf8')
  const {directives}=policyOf(html)
  assert.deepEqual(directives.get('connect-src'), ["'self'", 'https://subscriptions.pyrlyn.dev'])
  assert.deepEqual(directives.get('frame-src'), ['https://challenges.cloudflare.com'])
  const script=directives.get('script-src') ?? []
  assert.ok(script.includes("'self'") && script.includes('https://challenges.cloudflare.com'))
  for (const source of script) assert.ok(source === "'self'" || source === 'https://challenges.cloudflare.com' || /^'sha256-[A-Za-z0-9+/=]+'$/.test(source))
  assert.ok(!script.includes("'unsafe-inline'") && !script.includes("'unsafe-eval'"))
  assert.ok(!html.includes('<script src="https://challenges.cloudflare.com'), 'official widget is loaded lazily by the local script')
  assert.ok(html.includes('https://subscriptions.pyrlyn.dev/v1/subscriptions'))
  for (const file of await pages('build/site')) {
    const normal=policyOf(await readFile(file,'utf8')).directives
    assert.ok(![...normal.values()].flat().includes('https://challenges.cloudflare.com'))
    assert.ok(![...normal.values()].flat().includes('https://subscriptions.pyrlyn.dev'))
  }
})
