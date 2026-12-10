import assert from 'node:assert/strict'
import test from 'node:test'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { configFromEnv } from '../src/lib/config.ts'

// Public IDs of the other landings (landings/pyrlyn, landings/mailune). Vylnar must never use them.
const PYRLYN_GA_ID = 'G-61CRNDXXYK'
const PYRLYN_POSTHOG_KEY = 'phc_oirHFL4DjcX7uyo2fmEaiXB3KA25Qyv8HoAbVEv32xkH'
const VYLNAR_GA_ID = 'G-VYLNARTEST1'
const VYLNAR_POSTHOG_KEY = 'phc_vylnartestkey1'

test('analytics is off by default and has no fallback to the Pyrlyn IDs', () => {
  const c = configFromEnv({})
  assert.equal(c.gaMeasurementId, '')
  assert.equal(c.posthogKey, '')
  assert.equal(c.posthogHost, 'https://eu.i.posthog.com')
  assert.equal(c.deferAnalytics, true)
})

test('ids come from the build environment; invalid values and "off" disable them', () => {
  const c = configFromEnv({ GA_MEASUREMENT_ID: ` ${VYLNAR_GA_ID} `, POSTHOG_KEY: VYLNAR_POSTHOG_KEY, POSTHOG_HOST: 'https://us.i.posthog.com' })
  assert.equal(c.gaMeasurementId, VYLNAR_GA_ID)
  assert.equal(c.posthogKey, VYLNAR_POSTHOG_KEY)
  assert.equal(c.posthogHost, 'https://us.i.posthog.com')
  const off = configFromEnv({ GA_MEASUREMENT_ID: 'off', POSTHOG_KEY: 'off', PERF_DEFER_ANALYTICS: '0' })
  assert.equal(off.gaMeasurementId, '')
  assert.equal(off.posthogKey, '')
  assert.equal(off.deferAnalytics, false)
  assert.equal(configFromEnv({ GA_MEASUREMENT_ID: 'UA-1234' }).gaMeasurementId, '')
})

async function htmlFiles(dir) {
  const out = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...await htmlFiles(path))
    else if (/\.(html|js|mjs)$/.test(entry.name)) out.push(path)
  }
  return out
}

async function builtText(dir) {
  const files = await htmlFiles(dir)
  assert.ok(files.length > 0, dir + ' has built files')
  return (await Promise.all(files.map(f => readFile(f, 'utf8')))).join('\n')
}

async function buildWith(outDir, env) {
  const { build } = await import('astro')
  const clean = { ...process.env }
  for (const k of ['GA_MEASUREMENT_ID', 'POSTHOG_KEY', 'POSTHOG_HOST', 'PERF_DEFER_ANALYTICS']) delete clean[k]
  const saved = process.env
  process.env = { ...clean, ...env }
  try {
    await build({ outDir, logLevel: 'error' })
  } finally {
    process.env = saved
  }
}

test('default build contains no analytics and none of the Pyrlyn IDs', async () => {
  const text = await builtText('build/site')
  assert.ok(!text.includes(PYRLYN_GA_ID), 'Pyrlyn GA4 ID in the Vylnar build')
  assert.ok(!text.includes(PYRLYN_POSTHOG_KEY), 'Pyrlyn PostHog key in the Vylnar build')
  assert.ok(!text.includes('googletagmanager.com'), 'GA loader without a GA ID')
  assert.ok(!text.includes('posthog.init('), 'PostHog bootstrap without a PostHog key')
})

test('build with Vylnar IDs renders the deferred GA4 + PostHog bootstrap', async () => {
  const outDir = './build/analytics-test'
  await buildWith(outDir, { GA_MEASUREMENT_ID: VYLNAR_GA_ID, POSTHOG_KEY: VYLNAR_POSTHOG_KEY })
  const text = await builtText(outDir)
  assert.ok(text.includes(`const gaId = "${VYLNAR_GA_ID}";`))
  assert.ok(text.includes(`const phKey = "${VYLNAR_POSTHOG_KEY}";`))
  assert.ok(text.includes('const lazy = true;'))
  assert.ok(text.includes('googletagmanager.com/gtag/js?id='))
  assert.ok(text.includes('mask_all_text:!0'))
  assert.ok(text.includes('disable_session_recording:!0'))
  assert.ok(!text.includes(PYRLYN_GA_ID))
  assert.ok(!text.includes(PYRLYN_POSTHOG_KEY))
  for (const page of ['index.html', 'docs/index.html']) {
    const html = await readFile(join(outDir, page), 'utf8')
    assert.equal(html.split('posthog.init(').length - 1, 1, page)
  }
})
