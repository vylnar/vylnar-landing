import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { preview } from 'astro'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import AxeBuilder from '@axe-core/playwright'

const screenshots = 'build/screenshots'
// A proof-of-work challenge as the API issues it: SHA-256(salt + decimal number), a small search space.
function powChallenge(number) {
  const salt = 'cd'.repeat(16) + '?expires=1900000000'
  const challenge = createHash('sha256').update(salt + number).digest('hex')
  return { algorithm: 'SHA-256', challenge, maxnumber: 40, salt, signature: 'e'.repeat(64) }
}
// build/signup-preview is the opt-in build (PUBLIC_EARLY_ACCESS_ENABLED=true), made by `pnpm run build:signup-preview`
// before the tests; build/site is the default Coming Soon artifact and stays without registration.
const signupPreview = './build/signup-preview'
async function assertAccessible(page) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  assert.deepEqual(results.violations.map(v => [v.id, v.nodes.map(n => n.target)]), [])
}
const dialog = page => page.getByRole('dialog', { name: 'Verify you’re human' })
/** Completes the verification dialog that a valid form opens. */
async function verify(page) {
  await dialog(page).getByRole('checkbox', { name: 'I am human' }).check()
  await page.locator('#consent').check()
  await dialog(page).getByRole('button', { name: 'Continue' }).click()
}
test('default build has no active registration on the landing or Docs', async t => {
  const server = await preview({ server: { host: '127.0.0.1', port: 14320 } })
  t.after(() => server.stop())
  const browser = await chromium.launch({ channel: 'chrome' })
  t.after(() => browser.close())
  const context = await browser.newContext({ baseURL: 'http://127.0.0.1:' + server.port, viewport: { width: 1511, height: 1041 } })
  const page = await context.newPage()
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', message => { if (/Content Security Policy/i.test(message.text())) errors.push(message.text()) })
  for (const path of ['/', '/roadmap/', '/docs/', '/docs/privacy/']) {
    await page.goto(path, { waitUntil: 'networkidle' })
    assert.equal(await page.locator('input[type=email], #early-access, a[href*="#early-access"]').count(), 0, path)
    assert.doesNotMatch(await page.content(), /Get Early Access|early-access-v\d|\/v1\/early-access/, path)
    await page.locator('.header-cta').click()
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
      const availability = await page.getByRole('list', { name: 'Platform availability' }).textContent()
      assert.match(availability, /macOS\s*Coming soon.*Windows\s*Coming soon.*Linux\s*Coming soon/s)
      await assertAccessible(page)
    }
  }
  assert.deepEqual(errors, [])
  await page.locator('#coming-soon').getByRole('link', { name: 'Open Docs' }).click()
  await page.getByRole('searchbox').waitFor()
})
test('production preview', async t => {
  const server = await preview({ outDir: signupPreview, server: { host: '127.0.0.1', port: 14321 } })
  t.after(() => server.stop())
  const baseURL = 'http://127.0.0.1:' + server.port
  const browser = await chromium.launch({ channel: 'chrome' })
  t.after(() => browser.close())
  await mkdir(screenshots, { recursive: true })
  for (const [width, height] of [[1511,1041],[390,844],[320,700],[834,1112],[1024,768]]) {
    for (const colorScheme of ['light','dark']) {
      await t.test(colorScheme + ' at ' + width, async () => {
        const context = await browser.newContext({ baseURL, viewport:{width,height}, colorScheme })
        const page = await context.newPage()
        const violations = []
        page.on('console', message => { if (/Content Security Policy/i.test(message.text())) violations.push(message.text()) })
        await page.goto('/', { waitUntil:'networkidle' })
        assert.equal(await page.locator('html').getAttribute('data-theme'), colorScheme)
        assert.deepEqual(violations, [], 'the page CSP blocked one of its own resources')
        await page.screenshot({ path:screenshots+'/'+colorScheme+'-'+width+'.png', fullPage:true })
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        assert.equal(await page.getByRole('link', {name:/download/i}).count(), 0)
        assert.ok(await page.getByRole('group', { name: /Platform interest/ }).isVisible())
        assert.ok(await page.getByRole('checkbox', { name: 'Windows' }).isVisible())
        assert.ok(await page.getByRole('checkbox', { name: 'Linux' }).isVisible())
        assert.match(await page.locator('#early-access').textContent(), /macOS comes first\. Windows and Linux are planned\./)
        assert.ok(await page.locator('#platform-macos').isChecked())
        if (width === 390) {
          await page.getByRole('button',{name:'Menu'}).press('Enter')
          assert.equal(await page.locator('#nav').isVisible(), true)
          await page.keyboard.press('Escape')
          assert.equal(await page.getByRole('button',{name:'Menu'}).evaluate(b => b === document.activeElement), true)
          await page.getByRole('button',{name:'Menu'}).press('Enter')
          await page.locator('#nav a').last().press('Tab')
          assert.equal(await page.locator('#nav').isVisible(), false)
        }
        if (width === 1511 || width === 390) {
          await assertAccessible(page)
          for (const path of ['/roadmap/', '/docs/', '/docs/privacy/']) {
            await page.goto(path, { waitUntil: 'networkidle' })
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path)
            await assertAccessible(page)
          }
        }
        await context.close()
      })
    }
  }
  await t.test('navigation and guides resolve locally; only the official developer credit is external', async () => {
    const page = await browser.newPage({ baseURL })
    const seen = new Set()
    for (const path of ['/', '/roadmap/', '/docs/']) {
      await page.goto(path)
      for (const href of await page.locator('a').evaluateAll(links => links.map(link => link.href))) {
        const url = new URL(href)
        if (href === 'https://pyrlyn.dev/') continue // verified external developer credit; no network request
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
  await t.test('Get Early Access links focus the one form without a needless page jump', async () => {
    const page = await browser.newPage({ baseURL })
    await page.goto('/')
    const form = page.locator('#early-access form')
    assert.equal(await form.count(), 1)
    assert.equal(await form.getAttribute('action'), endpoint)
    assert.equal(await form.getAttribute('data-url'), endpoint)
    assert.equal(await form.getAttribute('method'), null)
    assert.equal(await form.locator('[name]').count(), 0)
    await page.locator('.header-cta').click()
    await page.waitForFunction(() => location.hash === '#early-access')
    assert.equal(await page.evaluate(() => document.activeElement.id), 'email')
    // The email is on screen now, so activating the link again only moves focus.
    const before = await page.evaluate(() => scrollY)
    await page.locator('#platform-linux').focus()
    await page.locator('.header-cta').dispatchEvent('click')
    assert.equal(await page.evaluate(() => document.activeElement.id), 'email')
    assert.equal(await page.evaluate(() => scrollY), before, 'a visible email needs no page scroll')
    await page.goto('/docs/')
    await page.locator('.header-cta').click()
    await page.waitForFunction(() => location.pathname === '/' && location.hash === '#early-access' && document.activeElement?.id === 'email')
    // Without JavaScript the submit button stays disabled, so no native submit can happen.
    const noScript = await browser.newContext({ baseURL, javaScriptEnabled: false, viewport: { width: 390, height: 844 } })
    const plain = await noScript.newPage()
    await plain.goto('/')
    assert.equal(await plain.locator('#early-access form button[type=submit]').isDisabled(), true)
    assert.match(await plain.locator('#early-access noscript').textContent(), /Enable JavaScript/)
    assert.equal(await plain.locator('#nav').isVisible(), true)
    assert.equal(await plain.getByRole('button', { name: 'Menu' }).isVisible(), false)
    assert.equal(await plain.locator('#verify').isVisible(), false)
    await plain.locator('#nav').getByRole('link', { name: 'Docs' }).click()
    assert.match(plain.url(), /docs\//)
    assert.equal(await plain.getByRole('searchbox').isDisabled(), true)
    assert.ok(await plain.locator('.cards a').first().isVisible())
    await noScript.close()
    for (const colorScheme of ['light','dark']) {
      const mobile = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, colorScheme })
      const mobilePage = await mobile.newPage()
      await mobilePage.goto('/')
      const cta = mobilePage.locator('.header-cta')
      const box = await cta.boundingBox()
      assert.ok(box && box.y >= 0 && box.y+box.height <= 844, 'early access is immediately reachable on mobile')
      await cta.click()
      assert.equal(await mobilePage.evaluate(() => document.activeElement.id), 'email')
      const email = await mobilePage.locator('#email').boundingBox()
      assert.ok(email && email.y >= 0 && email.y+email.height <= 844)
      await mobilePage.getByRole('button',{name:'Menu'}).click()
      await mobilePage.locator('#nav').getByRole('link',{name:'Get Early Access'}).click()
      assert.equal(await mobilePage.evaluate(() => document.activeElement.id), 'email')
      assert.ok(!(await mobilePage.locator('#nav').isVisible()))
      await mobile.close()
    }
    await page.close()
  })
  await t.test('nothing is requested before the verification succeeds; the dialog is a keyboard-safe modal', async () => {
    for (const [width, height, colorScheme] of [[1440,900,'dark'],[1440,900,'light'],[390,844,'dark'],[320,700,'light']]) {
      const context = await browser.newContext({ baseURL, viewport: { width, height }, colorScheme })
      const page = await context.newPage()
      const requests = []
      await page.route(/\/v1\/early-access/, route => { requests.push(route.request().url()); return route.abort() })
      await page.goto('/')
      const submit = page.locator('#early-access button[type=submit]')
      await submit.click()
      assert.equal(await dialog(page).count(), 0, 'an invalid form does not open the dialog')
      await page.locator('#email').fill('test@example.test')
      await page.keyboard.press('Enter')
      await dialog(page).waitFor()
      const proceed = dialog(page).getByRole('button', { name: 'Continue' })
      assert.equal(await page.evaluate(() => document.activeElement.id), 'human')
      assert.equal(await proceed.isDisabled(), true)
      await assertAccessible(page)
      assert.ok(await dialog(page).evaluate(el => el.scrollWidth <= el.clientWidth))
      await page.keyboard.press('Space')
      assert.equal(await proceed.isDisabled(), true, 'consent is required as well')
      await page.locator('#consent').press('Space')
      assert.equal(await proceed.isDisabled(), false)
      // The page behind a modal dialog cannot take focus.
      for (let i = 0; i < 8; i++) {
        await page.keyboard.press('Tab')
        assert.ok(await page.evaluate(() => document.activeElement === document.body || !!document.activeElement.closest('dialog')))
      }
      await page.keyboard.press('Escape')
      assert.equal(await dialog(page).count(), 0)
      assert.equal(await page.evaluate(() => document.activeElement.id), 'email', 'focus returns to where it was')
      for (const name of ['Cancel', 'Close']) {
        await submit.click()
        assert.equal(await page.locator('#human').isChecked(), false, 'every attempt is verified again')
        assert.equal(await page.locator('#consent').isChecked(), true)
        await dialog(page).getByRole('button', { name }).click()
        assert.equal(await dialog(page).count(), 0)
        assert.equal(await submit.evaluate(button => button === document.activeElement), true)
      }
      assert.equal(await page.locator('#email').inputValue(), 'test@example.test')
      assert.deepEqual(requests, [])
      await context.close()
    }
  })
  await t.test('reduced motion turns off transitions, animations and smooth scrolling', async () => {
    const context = await browser.newContext({ baseURL, reducedMotion: 'reduce' })
    const page = await context.newPage()
    for (const path of ['/', '/roadmap/', '/docs/']) {
      await page.goto(path)
      assert.deepEqual(await page.evaluate(() => {
        const moving = [...document.querySelectorAll('*')].filter(el => {
          const style = getComputedStyle(el)
          return [style.transitionDuration, style.animationDuration].some(value => value.split(',').some(part => parseFloat(part) > .01))
        }).map(el => el.tagName + '.' + el.className)
        return { moving, scroll: getComputedStyle(document.documentElement).scrollBehavior }
      }), { moving: [], scroll: 'auto' }, path)
    }
    await context.close()
  })
  await t.test('signup sends one JSON fetch; loading, success and error states', async () => {
    const page = await browser.newPage({ baseURL })
    const posts = []
    const challenges = []
    let release
    let pending
    const statuses = [202, 400, 403, 413, 415, 429, 503, 500]
    // Cross-origin JSON POST: answer the CORS preflight and expose the response to the page.
    const cors = { 'access-control-allow-origin': baseURL, 'access-control-allow-methods': 'POST',
      'access-control-allow-headers': 'Content-Type' }
    await page.route('**/v1/early-access/challenge', async route => {
      const req = route.request()
      challenges.push({ url: req.url(), method: req.method(), cookie: req.headers().cookie })
      await route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(powChallenge(12)) })
    })
    await page.route('**/v1/early-access', async route => {
      const req = route.request()
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
      posts.push({ url: req.url(), method: req.method(), type: req.headers()['content-type'], body: req.postDataJSON() })
      await pending
      await route.fulfill({ status: statuses[posts.length - 1], headers: cors })
    })
    await page.goto('/')
    await page.locator('.header-cta').click()
    await page.keyboard.type('test@example.test')
    const submit = page.locator('#early-access form button[type=submit]')
    const status = page.locator('#early-access [role=status]')
    await page.locator('#platform-macos').uncheck()
    await submit.click()
    assert.equal(await dialog(page).count(), 0)
    assert.equal(challenges.length, 0, 'no challenge before a platform is selected')
    assert.equal(await page.locator('#platform-macos').evaluate(input => input.validationMessage), 'Select at least one platform.')
    assert.equal(await status.getAttribute('aria-live'), 'polite')
    const messages = [
      /was received/, /Check your email/, /couldn’t accept your request/, /request is too large/, /reload the page/,
      /Too many/, /temporarily unavailable/, /couldn’t confirm/,
    ]
    for (const [index, message] of messages.entries()) {
      // Hold this attempt's response until the loading state has been checked.
      pending = new Promise(resolve => { release = resolve })
      await page.locator('#email').fill('test@example.test')
      await page.locator('#platform-macos').uncheck()
      await page.locator('#platform-windows').check()
      await page.locator('#platform-linux').check()
      await submit.press('Enter')
      await dialog(page).waitFor()
      assert.equal(challenges.length, index, 'no challenge before the verification')
      await verify(page)
      await status.getByText('Sending your request…').waitFor()
      assert.ok(await submit.isDisabled())
      assert.ok(await page.locator('#email').isDisabled())
      assert.ok(await page.locator('#platform-windows').isDisabled())
      assert.ok(await page.locator('#platform-linux').isDisabled())
      release()
      await status.getByText(message).waitFor()
      assert.equal(posts.length, index + 1)
      assert.ok(!(await submit.isDisabled()))
      assert.equal(await page.locator('#platform-macos').isChecked(), index === 0)
      assert.equal(await page.locator('#platform-windows').isChecked(), index !== 0)
      assert.equal(await page.locator('#platform-linux').isChecked(), index !== 0)
    }
    assert.equal(challenges.length, messages.length, 'one challenge per attempt')
    for (const challenge of challenges) {
      assert.equal(challenge.url, endpoint + '/challenge')
      assert.equal(challenge.method, 'GET')
      assert.equal(challenge.cookie, undefined)
    }
    const solved = powChallenge(12)
    for (const post of posts) {
      assert.equal(post.url, endpoint)
      assert.equal(post.method, 'POST')
      assert.equal(post.type, 'application/json')
      assert.deepEqual(post.body, {email:'test@example.test',consent:true,consent_version:'early-access-v2',website:'',platforms:['windows','linux'],
        pow:{algorithm:'SHA-256',challenge:solved.challenge,number:12,salt:solved.salt,signature:solved.signature}})
    }
    // The last attempt failed, so the entered values stay for a retry; a 202 resets them.
    assert.equal(await page.locator('#email').inputValue(), 'test@example.test')
    await page.close()
  })
  await t.test('an expired challenge is replaced once; a closed API stops before anything is posted', async () => {
    const page = await browser.newPage({ baseURL })
    const posts = []
    let fetched = 0
    let challengeStatus = 200
    let signupAnswers = [403, 202]
    const cors = { 'access-control-allow-origin': baseURL, 'access-control-allow-methods': 'POST',
      'access-control-allow-headers': 'Content-Type' }
    await page.route('**/v1/early-access/challenge', route => {
      fetched++
      return route.fulfill({ status: challengeStatus, headers: { ...cors, 'content-type': 'application/json' },
        body: JSON.stringify(challengeStatus === 200 ? powChallenge(fetched) : { error: 'unavailable' }) })
    })
    await page.route('**/v1/early-access', route => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
      posts.push(route.request().postDataJSON())
      const status = signupAnswers.shift()
      return route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json' },
        body: status === 403 ? JSON.stringify({ error: 'pow_expired' }) : '' })
    })
    await page.goto('/')
    const submit = page.locator('#early-access form button[type=submit]')
    const status = page.locator('#early-access [role=status]')
    await page.locator('#email').fill('test@example.test')
    await submit.click()
    await verify(page)
    await status.getByText(/was received/).waitFor()
    assert.deepEqual(posts.map(post => post.pow.number), [1, 2], 'a fresh challenge, solved again')
    // Collection switched off at the proxy: the challenge request already answers 503.
    posts.length = 0
    challengeStatus = 503
    await page.locator('#email').fill('test@example.test')
    await submit.click()
    await verify(page)
    await status.getByText(/temporarily unavailable/).waitFor()
    assert.equal(posts.length, 0)
    await page.close()
  })
  await t.test('the proof of work runs in a same-origin Web Worker and makes no third-party request', async () => {
    const page = await browser.newPage({ baseURL })
    const workers = []
    const requests = []
    page.on('worker', worker => workers.push(worker.url()))
    page.on('request', request => requests.push(request.url()))
    const cors = { 'access-control-allow-origin': baseURL, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'Content-Type' }
    await page.route('**/v1/early-access/challenge', route => route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(powChallenge(33)) }))
    await page.route('**/v1/early-access', route => route.fulfill({ status: route.request().method() === 'OPTIONS' ? 204 : 202, headers: cors }))
    await page.goto('/')
    await page.locator('#email').fill('test@example.test')
    await page.locator('#early-access form button[type=submit]').click()
    await verify(page)
    await page.locator('#early-access [role=status]').getByText(/was received/).waitFor()
    assert.equal(workers.length, 1)
    assert.ok(workers[0].startsWith(baseURL + '/_assets/'), workers[0])
    const foreign = requests.filter(url => !url.startsWith(baseURL) && !url.startsWith(endpoint))
    assert.deepEqual(foreign, [])
    await page.close()
  })
  await t.test('a network rejection does not confirm signup or discard the input', async () => {
    const page = await browser.newPage({ baseURL })
    await page.route(/\/v1\/early-access/, route => route.abort())
    await page.goto('/')
    await page.locator('#email').fill('test@example.test')
    await page.locator('#platform-macos').uncheck()
    await page.locator('#platform-linux').check()
    await page.locator('#early-access form button[type=submit]').click()
    await verify(page)
    await page.locator('#early-access [role=status]').getByText(/couldn’t confirm/).waitFor()
    assert.equal(await page.locator('#email').inputValue(), 'test@example.test')
    assert.equal(await page.locator('#consent').isChecked(), true)
    assert.equal(await page.locator('#platform-macos').isChecked(), false)
    assert.equal(await page.locator('#platform-linux').isChecked(), true)
    assert.equal(await page.locator('#early-access form button[type=submit]').isDisabled(), false)
    await page.close()
  })
  await t.test('skip link, metadata, favicon routes and canonical sitemap', async () => {
    const page = await browser.newPage({ baseURL })
    await page.goto('/')
    await page.getByRole('link', { name: 'Skip to content' }).focus()
    await page.keyboard.press('Enter')
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'main')
    for (const path of ['/', '/roadmap/', '/docs/', '/docs/launcher/', '/docs/privacy/']) {
      await page.goto(path)
      const canonical = 'https://vylnar.app' + path
      assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), canonical)
      assert.equal(await page.locator('meta[property="og:url"]').getAttribute('content'), canonical)
      assert.ok(await page.locator('meta[property="og:title"]').getAttribute('content'))
      assert.ok(await page.locator('meta[property="og:description"]').getAttribute('content'))
    }
    for (const name of ['favicon.ico', 'favicon.svg', 'favicon-16x16.png', 'favicon-32x32.png', 'favicon-48x48.png', 'apple-touch-icon.png']) {
      const icon = await page.request.get('/' + name)
      assert.equal(icon.status(), 200, name)
      assert.ok((await icon.body()).length > 0)
    }
    const robots = await page.request.get('/robots.txt')
    assert.equal(robots.status(), 200)
    assert.match(await robots.text(), /Sitemap: https:\/\/vylnar\.app\/sitemap\.xml/)
    const sitemap = await page.request.get('/sitemap.xml')
    assert.equal(sitemap.status(), 200)
    const xml = await sitemap.text()
    const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1])
    await page.goto('/docs/')
    const guides = await page.locator('.docs .cards a').evaluateAll(links => links.map(link => new URL(link.href).pathname))
    assert.deepEqual(urls.sort(), ['/', '/roadmap/', '/docs/', ...guides].map(path => 'https://vylnar.app' + path).sort())
    await page.close()
  })
  await t.test('docs search and theme persist', async () => {
    const page = await browser.newPage({ baseURL })
    await page.goto('/')
    await page.getByRole('button',{name:'Dark theme'}).click()
    await page.locator('footer').getByRole('link', { name: 'Docs' }).click()
    const results = page.locator('.docs-search-status')
    const search = page.getByRole('searchbox')
    await search.fill('zzzz-no-matching-guide')
    await results.getByText('No matching guides.').waitFor()
    assert.equal(await results.getAttribute('aria-live'), 'polite')
    await search.fill('launcher')
    await results.getByText(/1 guide|[2-9] guides/).waitFor()
    await page.locator('.cards a').filter({hasText:'Launcher'}).first().click()
    assert.match(page.url(),/docs\/launcher\//)
    assert.equal(await page.locator('html').getAttribute('data-theme'),'dark')
  })
})
