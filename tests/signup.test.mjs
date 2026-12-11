import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { solveChallenge } from '../src/lib/pow.ts'
import { earlyAccessPayload, sendEarlyAccess, signupResult } from '../src/lib/signup.ts'

import { availabilityLabel, platformEditions, waitlistState } from '../src/lib/platforms.ts'

const endpoint = 'https://api.vylnar.app/v1/early-access'
const payload = { email: 'fixture@example.test', consent: true, consent_version: 'early-access-v2', website: '', platforms: ['windows', 'linux'] }

// A challenge as the API issues it (SHA-256 of salt + decimal number), with a small search space for tests.
// The signature is opaque to the browser: it only has to be sent back unchanged.
function issue(number = 7, salt = 'aa'.repeat(16) + '?expires=1900000000', maxnumber = 20) {
  const challenge = createHash('sha256').update(salt + number).digest('hex')
  return { algorithm: 'SHA-256', challenge, maxnumber, salt, signature: 'f'.repeat(64) }
}
const solver = async challenge => solveChallenge(challenge)
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

/** A scripted API: challenges are served in order, signup answers come from `answers`. */
function api(answers, { challenges = [] } = {}) {
  const calls = []
  const send = async (url, options) => {
    calls.push({ url, ...options })
    if (url === endpoint + '/challenge') {
      const next = challenges.shift() ?? issue()
      return next instanceof Response ? next : json(next)
    }
    assert.equal(url, endpoint)
    const answer = answers.shift()
    return answer instanceof Response ? answer : new Response(answer.body ?? null, { status: answer.status })
  }
  return { calls, send }
}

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

test('proof-of-work error codes map to specific messages', () => {
  assert.match(signupResult(403, 'pow_expired').message, /expired/)
  assert.match(signupResult(403, 'pow_replayed').message, /expired/)
  assert.match(signupResult(403, 'pow_invalid').message, /reload the page/)
  assert.match(signupResult(400, 'pow_required').message, /reload the page/)
  assert.equal(signupResult(400, 'pow_required').focusEmail, false)
  assert.match(signupResult(403).message, /from vylnar\.app/)
  assert.equal(signupResult(403, 'pow_invalid').confirmed, false)
})

test('the solver finds the number behind the challenge and hands the signature back unchanged', async () => {
  for (const number of [0, 7, 20]) {
    const challenge = issue(number)
    const solution = await solveChallenge(challenge)
    assert.deepEqual(solution, { algorithm: 'SHA-256', challenge: challenge.challenge, number, salt: challenge.salt, signature: challenge.signature })
  }
  // Spans several hashing batches.
  const wide = issue(1300, 'bb'.repeat(16) + '?expires=1900000000', 2000)
  assert.equal((await solveChallenge(wide)).number, 1300)
})

test('the solver rejects what the API would never issue, and can be aborted', async () => {
  await assert.rejects(solveChallenge({ ...issue(), algorithm: 'SHA-1' }), /unsupported/)
  await assert.rejects(solveChallenge({ ...issue(), maxnumber: 1e9 }), /unsupported/)
  await assert.rejects(solveChallenge({ ...issue(), maxnumber: -1 }), /unsupported/)
  await assert.rejects(solveChallenge({ ...issue(), challenge: '0'.repeat(64) }), /no solution/)
  await assert.rejects(solveChallenge(issue(), AbortSignal.abort()), /aborted/)
})

test('a signup fetches a challenge, solves it and posts JSON with the answer and without credentials', async () => {
  const { calls, send } = api([{ status: 202 }])
  const result = await sendEarlyAccess(endpoint, payload, { send, solve: solver })
  assert.equal(result.confirmed, true)
  assert.equal(calls.length, 2)
  const [challenge, signup] = calls
  assert.equal(challenge.url, endpoint + '/challenge')
  assert.equal(challenge.method, 'GET')
  assert.equal(signup.method, 'POST')
  for (const call of calls) {
    assert.equal(call.mode, 'cors')
    assert.equal(call.credentials, 'omit')
    assert.equal(call.redirect, 'error')
  }
  assert.equal(signup.headers['Content-Type'], 'application/json')
  const expected = issue()
  assert.deepEqual(JSON.parse(signup.body), {
    ...payload,
    pow: { algorithm: 'SHA-256', challenge: expected.challenge, number: 7, salt: expected.salt, signature: expected.signature },
  })
})

test('an expired or replayed challenge is replaced once, then the failure is reported', async () => {
  for (const code of ['pow_expired', 'pow_replayed']) {
    const retried = api([{ status: 403, body: JSON.stringify({ error: code }) }, { status: 202 }], { challenges: [issue(3), issue(9)] })
    const ok = await sendEarlyAccess(endpoint, payload, { send: retried.send, solve: solver })
    assert.equal(ok.confirmed, true, code)
    assert.equal(retried.calls.length, 4)
    assert.deepEqual(retried.calls.filter(call => call.method === 'POST').map(call => JSON.parse(call.body).pow.number), [3, 9])

    const twice = api([{ status: 403, body: JSON.stringify({ error: code }) }, { status: 403, body: JSON.stringify({ error: code }) }])
    const failedTwice = await sendEarlyAccess(endpoint, payload, { send: twice.send, solve: solver })
    assert.equal(failedTwice.confirmed, false)
    assert.match(failedTwice.message, /expired/)
    assert.equal(twice.calls.filter(call => call.method === 'POST').length, 2)
  }
})

test('other API errors are reported with their own message and are not retried', async () => {
  const cases = [
    [{ status: 403, body: JSON.stringify({ error: 'pow_invalid' }) }, /reload the page/],
    [{ status: 400, body: JSON.stringify({ error: 'pow_required' }) }, /reload the page/],
    [{ status: 400 }, /Check your email/],
    [{ status: 429 }, /Too many/],
    [{ status: 503, body: JSON.stringify({ error: 'unavailable' }) }, /temporarily unavailable/],
    [{ status: 500, body: 'not json' }, /couldn’t confirm/],
  ]
  for (const [answer, message] of cases) {
    const { calls, send } = api([answer])
    const result = await sendEarlyAccess(endpoint, payload, { send, solve: solver })
    assert.equal(result.confirmed, false)
    assert.match(result.message, message)
    assert.equal(calls.filter(call => call.method === 'POST').length, 1)
  }
})

test('when the challenge cannot be fetched nothing is posted, and collection being off reads as unavailable', async () => {
  for (const [challenge, message] of [
    [new Response(null, { status: 503 }), /temporarily unavailable/],
    [new Response(null, { status: 429 }), /Too many/],
    [new Response(null, { status: 403 }), /from vylnar\.app/],
    [json({ unexpected: true }), /couldn’t confirm/],
    [new Response('<html>', { status: 200 }), /couldn’t confirm/],
  ]) {
    const { calls, send } = api([], { challenges: [challenge] })
    const result = await sendEarlyAccess(endpoint, payload, { send, solve: solver })
    assert.equal(result.confirmed, false)
    assert.match(result.message, message)
    assert.equal(calls.some(call => call.method === 'POST'), false, 'no signup without a challenge')
  }
})

test('a failing solver never posts the email', async () => {
  const { calls, send } = api([{ status: 202 }])
  const result = await sendEarlyAccess(endpoint, payload, { send, solve: async () => { throw new Error('no solution') } })
  assert.equal(result.confirmed, false)
  assert.equal(calls.some(call => call.method === 'POST'), false)
})

test('synthetic network failure leaves receipt unknown', async () => {
  const result = await sendEarlyAccess(endpoint, payload, { send: async () => { throw Error('synthetic network failure') }, solve: solver })
  assert.equal(result.confirmed, false)
  assert.match(result.message, /couldn’t confirm/)
})

test('bounded request timeout aborts and cannot confirm receipt', async () => {
  let aborted = false
  const result = await sendEarlyAccess(endpoint, payload, {
    send: async (_url, options) => new Promise((_resolve, reject) => {
      options.signal.addEventListener('abort', () => { aborted = true; reject(Error('synthetic abort')) }, { once: true })
    }),
    timeoutMs: 5,
    solve: solver,
  })
  assert.equal(aborted, true)
  assert.equal(result.confirmed, false)
  assert.match(result.message, /timed out/)
})
