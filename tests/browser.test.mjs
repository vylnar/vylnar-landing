import assert from 'node:assert/strict'
import test from 'node:test'
import { build, preview } from 'astro'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import AxeBuilder from '@axe-core/playwright'

const screenshots = 'build/screenshots'
const outDir = './build/signup-preview'
test('default build has no active registration on the landing or Docs', async t => {
  const server = await preview({ server: { host: '127.0.0.1', port: 14320 } })
  t.after(() => server.stop())
  const browser = await chromium.launch({ channel: 'chrome' })
  t.after(() => browser.close())
  const context = await browser.newContext({ baseURL: 'http://127.0.0.1:' + server.port })
  const page = await context.newPage()
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  for (const path of ['/', '/docs/', '/docs/privacy/']) {
    await page.goto(path, { waitUntil: 'networkidle' })
    assert.equal(await page.locator('input[type=email], #early-access, a[href*="#early-access"]').count(), 0)
    assert.doesNotMatch(await page.content(), /Get Early Access|early-access-v1|\/v1\/early-access/)
    await page.locator('nav a[href="/#coming-soon"]').click()
    await page.locator('#coming-soon').waitFor()
    await page.waitForFunction(() => document.activeElement?.id === 'coming-soon')
  }
  for (const [width, height] of [[390,844],[1511,1041]]) {
    await page.setViewportSize({ width, height })
    for (const colorScheme of ['light','dark']) {
      await page.emulateMedia({ colorScheme })
      await page.goto('/', { waitUntil: 'networkidle' })
      assert.equal(await page.locator('html').getAttribute('data-theme'), colorScheme)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      const results = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()
      assert.deepEqual(results.violations.map(v => [v.id, v.nodes.map(n => n.target)]), [])
    }
  }
  assert.deepEqual(errors, [])
  await page.locator('.intro .primary').click()
  await page.getByRole('searchbox').waitFor()
})
test('production preview', async t => {
  process.env.PUBLIC_EARLY_ACCESS_ENABLED = 'true'
  delete process.env.PUBLIC_EARLY_ACCESS_URL
  await build({ outDir })
  const server = await preview({ outDir, server: { host: '127.0.0.1', port: 14321 } })
  t.after(() => server.stop())
  const baseURL = 'http://127.0.0.1:' + server.port
  const browser = await chromium.launch({ channel: 'chrome' })
  t.after(() => browser.close())
  await mkdir(screenshots, { recursive: true })
  for (const [width, height] of [[1511,1041],[390,844],[320,700],[1024,768]]) {
    for (const colorScheme of ['light','dark']) {
      await t.test(colorScheme + ' at ' + width, async () => {
        const context = await browser.newContext({ baseURL, viewport:{width,height}, colorScheme })
        const page = await context.newPage()
        await page.goto('/', { waitUntil:'networkidle' })
        assert.equal(await page.locator('html').getAttribute('data-theme'), colorScheme)
        await page.screenshot({ path:screenshots+'/'+colorScheme+'-'+width+'.png', fullPage:true })
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        assert.equal(await page.getByRole('link', {name:/download/i}).count(), 0)
        if (width === 390) {
          await page.getByRole('button',{name:'Menu'}).press('Enter')
          assert.equal(await page.locator('nav').isVisible(), true)
          await page.keyboard.press('Escape')
          assert.equal(await page.getByRole('button',{name:'Menu'}).evaluate(b => b === document.activeElement), true)
          await page.getByRole('button',{name:'Menu'}).press('Enter')
          await page.locator('nav a').last().press('Tab')
          assert.equal(await page.locator('nav').isVisible(), false)
        }
        if (width === 1511 || width === 390) {
          const results = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()
          assert.deepEqual(results.violations.map(v => [v.id, v.nodes.map(n => n.target)]), [])
        }
        await context.close()
      })
    }
  }
  await t.test('all navigation and guides resolve locally', async () => {
    const page = await browser.newPage({ baseURL })
    const seen = new Set()
    for (const path of ['/', '/docs/']) {
      await page.goto(path)
      for (const href of await page.locator('a').evaluateAll(links => links.map(link => link.href))) {
        const url = new URL(href)
        assert.equal(url.origin, baseURL)
        if (!seen.has(href)) {
          const result = await page.request.get(href)
          assert.equal(result.status(), 200, href)
          if (url.hash) assert.ok((await result.text()).includes('id="' + url.hash.slice(1) + '"'), href)
          seen.add(href)
        }
      }
    }
  })
  const endpoint = 'https://api.vylnar.app/v1/early-access'
  await t.test('Get Early Access links scroll to the form and focus the email field', async () => {
    const page = await browser.newPage({ baseURL })
    await page.goto('/')
    const form = page.locator('#early-access form')
    assert.equal(await form.count(), 1)
    assert.equal(await form.getAttribute('action'), endpoint)
    assert.equal(await form.getAttribute('data-url'), endpoint)
    assert.equal(await form.getAttribute('method'), null)
    assert.equal(await form.locator('[name]').count(), 0)
    for (const link of [page.locator('.intro .primary'), page.locator('footer a[href="/#early-access"]')]) {
      await page.goto('/')
      await link.click()
      await page.waitForFunction(() => location.hash === '#early-access')
      assert.equal(await page.evaluate(() => document.activeElement.id), 'email')
    }
    // Without JavaScript the submit button stays disabled, so no native submit can happen.
    const noScript = await browser.newContext({ baseURL, javaScriptEnabled: false })
    const plain = await noScript.newPage()
    await plain.goto('/')
    assert.equal(await plain.locator('#early-access form button[type=submit]').isDisabled(), true)
    assert.match(await plain.locator('#early-access noscript').textContent(), /Enable JavaScript/)
    await noScript.close()
    await page.close()
  })
  await t.test('signup sends one JSON fetch; loading, success and error states', async () => {
    const page = await browser.newPage({ baseURL })
    const posts = []
    let release
    let pending
    const statuses = [202, 400, 403, 415, 429, 503, 500]
    // Cross-origin JSON POST: answer the CORS preflight and expose the response to the page.
    const cors = { 'access-control-allow-origin': baseURL, 'access-control-allow-methods': 'POST',
      'access-control-allow-headers': 'Content-Type' }
    await page.route('**/v1/early-access', async route => {
      const req = route.request()
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
      posts.push({ url: req.url(), method: req.method(), type: req.headers()['content-type'], body: req.postDataJSON() })
      await pending
      await route.fulfill({ status: statuses[posts.length - 1], headers: cors })
    })
    await page.goto('/')
    await page.locator('.intro .primary').click()
    await page.keyboard.type('test@example.test')
    await page.keyboard.press('Enter')
    assert.equal(posts.length, 0, 'consent is required')
    await page.locator('#consent').press('Space')
    const submit = page.locator('#early-access form button[type=submit]')
    const status = page.locator('#early-access [role=status]')
    assert.equal(await status.getAttribute('aria-live'), 'polite')
    const messages = [
      /was received/, /Check your email/, /couldn’t accept your request/, /reload the page/,
      /Too many/, /Early access is not open yet/, /couldn’t send/,
    ]
    for (const [index, message] of messages.entries()) {
      // Hold this attempt's response until the loading state has been checked.
      pending = new Promise(resolve => { release = resolve })
      await page.locator('#email').fill('test@example.test')
      await page.locator('#consent').check()
      await submit.press('Enter')
      await status.getByText('Sending your request…').waitFor()
      assert.ok(await submit.isDisabled())
      assert.ok(await page.locator('#email').isDisabled())
      release()
      await status.getByText(message).waitFor()
      assert.equal(posts.length, index + 1)
      assert.ok(!(await submit.isDisabled()))
    }
    for (const post of posts) {
      assert.equal(post.url, endpoint)
      assert.equal(post.method, 'POST')
      assert.equal(post.type, 'application/json')
      assert.deepEqual(post.body, {email:'test@example.test',consent:true,consent_version:'early-access-v1',website:''})
    }
    // The last attempt failed, so the entered values stay for a retry; a 202 resets them.
    assert.equal(await page.locator('#email').inputValue(), 'test@example.test')
    await page.close()
  })
  await t.test('docs search and theme persist', async () => {
    const page = await browser.newPage({ baseURL })
    await page.goto('/')
    await page.getByRole('button',{name:'Dark theme'}).click()
    await page.locator('nav').getByText('Docs').click()
    await page.getByRole('searchbox').fill('launcher')
    await page.locator('.cards a').filter({hasText:'Launcher'}).first().click()
    assert.match(page.url(),/docs\/launcher\//)
    assert.equal(await page.locator('html').getAttribute('data-theme'),'dark')
  })
})
