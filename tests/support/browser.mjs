import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { chromium } from 'playwright-core'

const require = createRequire(import.meta.url)
export const playwrightVersion = '1.66.1'
export const browserVersion = '161.0.8219.4'

export async function launchBrowser() {
  assert.equal(require('playwright-core/package.json').version, playwrightVersion)
  assert.equal(process.env.TEST_CHROME_PATH, undefined, 'Use the lockfile-pinned Chromium; run pnpm run browser:install')
  const browser = await chromium.launch({
    args: ['--force-color-profile=srgb'],
  })
  try {
    assert.equal(browser.version(), browserVersion, 'Unexpected Chromium version')
    return browser
  } catch (error) {
    await browser.close()
    throw error
  }
}
