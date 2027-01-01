import { test, expect } from '@playwright/test'
import { guardExternalRequests } from '@pyrlyn/landing-kit/playwright'
import { mockTurnstile } from '../support/turnstile-fixture.mjs'

const signup = process.env.VYLNAR_VISUAL_VARIANT === 'signup'
async function ready(page) {
  await page.waitForLoadState('networkidle')
  await page.evaluate(async () => {
    await document.fonts.ready
    // Trigger lazy artwork in actual viewport order, return to the top before full-page capture.
    for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight) {
      scrollTo(0, y)
      await new Promise(resolve => requestAnimationFrame(resolve))
    }
    scrollTo(0, 0)
    await Promise.all([...document.images].map(image => image.decode()))
  })
  await page.waitForLoadState('networkidle')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
}

test.beforeEach(async ({ context, baseURL }) => {
  await guardExternalRequests(context, baseURL)
})

test('landing @visual', async ({ page }) => {
  await page.goto('/')
  await ready(page)
  await expect(page.locator('#early-access')).toHaveCount(signup ? 1 : 0)
  await expect(page).toHaveScreenshot('landing.png', { fullPage: true })
})

test('mobile navigation @visual', async ({ page }) => {
  test.skip(page.viewportSize().width !== 390, 'Mobile menu only')
  await page.goto('/')
  await ready(page)
  await page.getByRole('button', { name: 'Menu' }).click()
  await expect(page.locator('#nav')).toBeVisible()
  await expect(page).toHaveScreenshot('nav.png')
})

test('verification dialog @visual', async ({ page }) => {
  test.skip(!signup, 'Registration is disabled in the closed artifact')
  await mockTurnstile(page)
  // The shared context guard blocks every external request; additionally fail
  // if a test attempts a POST. Only an inert local CAPTCHA script is fulfilled.
  const posts = []
  await page.route(/\/v1\/subscriptions/, route => {
    posts.push(route.request().method())
    return route.abort()
  })
  await page.goto('/')
  await ready(page)
  await page.locator('#email').fill('test@example.test')
  await page.locator('#early-access button[type=submit]').click()
  const dialog = page.getByRole('dialog', { name: 'Verify you’re human' })
  await expect(dialog.getByRole('button', { name: 'Complete fixture security check' })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Continue' })).toBeDisabled()
  await expect(page).toHaveScreenshot('dialog.png')
  expect(posts).toEqual([])
})
