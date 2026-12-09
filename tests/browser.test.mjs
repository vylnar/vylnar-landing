import assert from 'node:assert/strict'
import test from 'node:test'
import { preview } from 'astro'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import AxeBuilder from '@axe-core/playwright'

const screenshots = 'build/screenshots'
test('production preview', async t => {
  const server = await preview({ server: { host: '127.0.0.1', port: 14321 } })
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
  await t.test('early access section has no signup form; docs search and theme persist', async () => {
    const page = await browser.newPage({ baseURL })
    await page.goto('/')
    await page.locator('.intro .primary').press('Enter')
    await page.waitForFunction(() => location.hash === '#early-access')
    assert.equal(await page.locator('form').count(), 0)
    assert.equal(await page.locator('input').count(), 0)
    await page.getByRole('button',{name:'Dark theme'}).click()
    await page.locator('nav').getByText('Docs').click()
    await page.getByRole('searchbox').fill('launcher')
    await page.locator('.cards a').filter({hasText:'Launcher'}).first().click()
    assert.match(page.url(),/docs\/launcher\//)
    assert.equal(await page.locator('html').getAttribute('data-theme'),'dark')
  })
})
