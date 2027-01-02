import assert from 'node:assert/strict'
import test from 'node:test'
import { legacyBrowserMode } from './support/legacy-browser-mode.mjs'

test('legacy browser mode preserves ordinary Chrome and explicitly selects locked Chromium', () => {
  assert.equal(legacyBrowserMode(undefined), 'chrome')
  assert.equal(legacyBrowserMode('locked-chromium'), 'locked-chromium')
})

test('legacy browser mode rejects every unsupported explicit selection', () => {
  for (const value of ['', 'chrome', 'chromium', 'auto', 'fallback', '/opt/google/chrome/chrome']) {
    assert.throws(() => legacyBrowserMode(value), /Unexpected VYLNAR_CAPTURE_BROWSER/)
  }
})
