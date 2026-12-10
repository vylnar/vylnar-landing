import assert from 'node:assert/strict'
import test from 'node:test'
import { earlyAccessPayload, sendEarlyAccess, signupResult } from '../src/lib/signup.ts'
import { availabilityLabel, platformEditions, waitlistState } from '../src/lib/platforms.ts'

const endpoint = 'https://api.vylnar.app/v1/early-access'
const payload = { email: 'fixture@example.test', consent: true, consent_version: 'early-access-v2', website: '', platforms: ['windows', 'linux'] }

test('Mac release changes only Mac status; Windows and Linux waitlist remains independent', () => {
  const current = waitlistState()
  assert.deepEqual(current.eligible.map(edition => edition.id), ['macos', 'windows', 'linux'])
  assert.equal(current.defaultPlatform, 'macos')
  assert.ok(platformEditions.every(edition => edition.availability === 'coming-soon'))
  const afterMacRelease = platformEditions.map(edition => edition.id === 'macos' ? { ...edition, availability: 'released' } : edition)
  assert.equal(availabilityLabel(afterMacRelease[0]), 'Released')
  assert.deepEqual(waitlistState(afterMacRelease).eligible.map(edition => edition.id), ['windows', 'linux'])
  assert.equal(waitlistState(afterMacRelease).defaultPlatform, undefined)
  assert.ok(afterMacRelease.slice(1).every(edition => availabilityLabel(edition) === 'Coming soon'))
})

test('platform interests use consent v2, preserve exact choices, and reject invalid sets', () => {
  assert.deepEqual(earlyAccessPayload(payload.email, true, '', ['windows', 'linux']), payload)
  for (const platforms of [['macos'], ['windows'], ['linux'], ['macos', 'windows'], ['macos', 'linux'], ['macos', 'windows', 'linux']]) {
    assert.deepEqual(earlyAccessPayload(payload.email, true, '', platforms).platforms, platforms)
  }
  assert.deepEqual(earlyAccessPayload(payload.email, true, '', ['linux', 'windows']).platforms, ['windows', 'linux'])
  for (const invalid of [[], ['MACOS'], ['other'], ['linux', 'linux'], ['windows', 'other']]) {
    assert.throws(() => earlyAccessPayload(payload.email, true, '', invalid), /Invalid platform selection/)
  }
})

test('only the API 202 status confirms receipt, errors reflect the actual contract', () => {
  assert.equal(signupResult(202).confirmed, true)
  for (const status of [200, 201, 204, 400, 403, 413, 415, 429, 500, 503]) assert.equal(signupResult(status).confirmed, false)
  assert.match(signupResult(413).message, /too large/)
  assert.match(signupResult(503).message, /temporarily unavailable/)
  assert.equal(signupResult(400).focusEmail, true)
})

test('synthetic fetch receives JSON without credentials or redirects', async () => {
  let calls = 0
  const result = await sendEarlyAccess(endpoint, payload, async (url, options) => {
    calls++
    assert.equal(url, endpoint)
    assert.equal(options.method, 'POST')
    assert.equal(options.mode, 'cors')
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'error')
    assert.equal(options.headers['Content-Type'], 'application/json')
    assert.deepEqual(JSON.parse(options.body), payload)
    return new Response(null, { status: 202 })
  })
  assert.equal(calls, 1)
  assert.equal(result.confirmed, true)
})

test('synthetic network failure leaves receipt unknown', async () => {
  const result = await sendEarlyAccess(endpoint, payload, async () => { throw Error('synthetic network failure') })
  assert.equal(result.confirmed, false)
  assert.match(result.message, /couldn’t confirm/)
})

test('bounded request timeout aborts and cannot confirm receipt', async () => {
  let aborted = false
  const result = await sendEarlyAccess(endpoint, payload, async (_url, options) => new Promise((_resolve, reject) => {
    options.signal.addEventListener('abort', () => { aborted = true; reject(Error('synthetic abort')) }, { once: true })
  }), 5)
  assert.equal(aborted, true)
  assert.equal(result.confirmed, false)
  assert.match(result.message, /timed out/)
})
