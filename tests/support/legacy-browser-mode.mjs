import assert from 'node:assert/strict'

export function legacyBrowserMode(value) {
  if (value === undefined) return 'chrome'
  assert.equal(value, 'locked-chromium', 'Unexpected VYLNAR_CAPTURE_BROWSER; select locked-chromium explicitly')
  return value
}
