import assert from 'node:assert/strict'
import test from 'node:test'
import { preview } from 'astro'
import { chromium } from 'playwright-core'

const creditURL = 'https://pyrlyn.dev/'
test('developer endorsement is accessible, themed, and crawlable', async t => {
  const server = await preview({ server: { host: '127.0.0.1', port: 14329 } })
  t.after(() => server.stop())
  const baseURL = 'http://127.0.0.1:' + server.port
  const browser = await chromium.launch({ channel: 'chrome' })
  t.after(() => browser.close())
  for (const width of [320, 390, 768, 1024, 1511]) {
    for (const colorScheme of ['light', 'dark']) {
      await t.test(`${colorScheme} at ${width}`, async () => {
        const context = await browser.newContext({ baseURL, viewport: { width, height: 844 }, colorScheme })
        const page = await context.newPage()
        await page.goto('/')
        assert.equal(await page.locator('html').getAttribute('data-theme'), colorScheme)
        const credits = page.getByRole('link', { name: 'by Pyrlyn', exact: true })
        assert.equal(await credits.count(), 2)
        for (const location of ['header', 'footer']) {
          const credit = page.locator(location).getByRole('link', { name: 'by Pyrlyn', exact: true })
          assert.equal(await credit.getAttribute('href'), creditURL)
          assert.equal(await credit.isVisible(), true)
          const box = await credit.boundingBox()
          assert.ok(box && box.x >= 0 && box.x + box.width <= width)
          await credit.focus()
          assert.equal(await credit.evaluate(a => a === document.activeElement), true)
        }
        assert.equal(await page.locator('header .brand').getAttribute('href'), '/')
        assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), 'https://vylnar.app/')
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        await page.getByRole('button', { name: colorScheme === 'light' ? 'Dark theme' : 'Light theme' }).click()
        const next = colorScheme === 'light' ? 'dark' : 'light'
        assert.equal(await page.locator('html').getAttribute('data-theme'), next)
        assert.equal(await page.locator('header .pyrlyn-credit').isVisible(), true)
        await context.close()
      })
    }
  }
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false })
  const page = await context.newPage()
  for (const path of ['/', '/docs/']) {
    await page.goto(path)
    for (const region of ['header', 'footer']) {
      const link = page.locator(region).getByRole('link', { name: 'by Pyrlyn', exact: true })
      assert.equal(await link.getAttribute('href'), creditURL)
      assert.equal(await link.isVisible(), true)
    }
  }
  // Never transmit a request to the external site from this test.
  let requested = false
  await context.route(creditURL, async route => { requested = true; await route.fulfill({ body: 'Developer website fixture' }) })
  await page.locator('header').getByRole('link', { name: 'by Pyrlyn', exact: true }).press('Enter')
  await page.waitForURL(creditURL)
  assert.equal(requested, true)
  await context.close()
})
