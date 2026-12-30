import assert from 'node:assert/strict'
import test from 'node:test'
import { earlyAccessPayload, sendEarlyAccess, signupResult } from '../src/lib/signup.ts'
import { subscriptionEndpoint as endpoint, subscriptionUrl } from '../src/lib/subscription-config.ts'
import { verificationSession } from '../src/lib/turnstile.ts'
import { availabilityLabel, platformEditions, waitlistState } from '../src/lib/platforms.ts'
const payload = { email: 'fixture@example.test', domain: 'vylnar.app', slugs: ['windows', 'linux'], consent: true, consent_version: 'early-access-v2', website: '' }
const token = 'synthetic-fixture-token'

test('Mac release changes only Mac status; Windows and Linux remain independent', () => {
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
test('platform interests preserve exact choices and consent v2, reject invalid sets and honeypot', () => {
  assert.deepEqual(earlyAccessPayload(payload.email, true, '', ['windows', 'linux']), payload)
  for (const platforms of [['macos'], ['windows'], ['linux'], ['macos', 'windows'], ['macos', 'linux'], ['macos', 'windows', 'linux']]) {
    assert.deepEqual(earlyAccessPayload(payload.email, true, '', platforms).slugs, platforms)
  }
  assert.deepEqual(earlyAccessPayload(payload.email, true, '', ['linux', 'windows']).slugs, ['windows', 'linux'])
  for (const invalid of [[], ['MACOS'], ['other'], ['linux', 'linux'], ['windows', 'other']]) {
    assert.throws(() => earlyAccessPayload(payload.email, true, '', invalid), /Invalid platform selection/)
  }
  assert.throws(() => earlyAccessPayload(payload.email, false, '', ['macos']), /Consent/)
  assert.throws(() => earlyAccessPayload(payload.email, true, 'bot', ['macos']), /Verification/)
})
test('only approved production endpoint and isolated loopback fixture accepted', () => {
  assert.equal(subscriptionUrl(), endpoint)
  assert.equal(subscriptionUrl(endpoint), endpoint)
  assert.equal(subscriptionUrl('http://127.0.0.1:8788/v1/subscriptions'), 'http://127.0.0.1:8788/v1/subscriptions')
  for (const invalid of ['https://evil.example/v1/subscriptions', 'https://subscriptions.pyrlyn.dev/v1/subscriptions?x=1', '/v1/subscriptions', 'http://subscriptions.pyrlyn.dev/v1/subscriptions', 'https://api.vylnar.app/v1/early-access', 'http://127.0.0.1:8788/v1/subscriptions#fragment']) {
    assert.throws(() => subscriptionUrl(invalid))
  }
})
test('only 202 confirms receipt, no duplicate or marketing claim', () => {
  assert.equal(signupResult(202).confirmed, true)
  for (const status of [200, 201, 204, 400, 403, 413, 415, 429, 500, 503]) assert.equal(signupResult(status).confirmed, false)
  assert.match(signupResult(403).message, /verify again/)
  assert.match(signupResult(413).message, /too large/)
  assert.match(signupResult(503).message, /temporarily unavailable/)
  assert.equal(signupResult(400).focusEmail, true)
})
test('one atomic JSON batch, no challenge fetch or credentials, no automatic retry', async () => {
  const calls = []
  const send = async (url, options) => { calls.push({ url, ...options }); return new Response(null, {status:202}) }
  const result = await sendEarlyAccess(endpoint, payload, token, {send})
  assert.equal(result.confirmed, true)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, endpoint)
  assert.equal(calls[0].method, 'POST')
  assert.equal(calls[0].mode, 'cors')
  assert.equal(calls[0].credentials, 'omit')
  assert.equal(calls[0].redirect, 'error')
  assert.equal(calls[0].headers['Content-Type'], 'application/json')
  assert.deepEqual(JSON.parse(calls[0].body), {...payload,turnstileToken:token})
  for (const status of [400,403,429,503,500]) {
    let attempts=0
    const result=await sendEarlyAccess(endpoint,payload,token,{send:async()=>{attempts++;return new Response(null,{status})}})
    assert.equal(result.confirmed,false);assert.equal(attempts,1)
  }
})
test('missing/oversize token and invalid consent/honeypot never post', async () => {
  let calls=0
  const send=async()=>{calls++;return new Response(null,{status:202})}
  for (const invalid of ['', 'x'.repeat(2049)]) assert.equal((await sendEarlyAccess(endpoint,payload,invalid,{send})).confirmed,false)
  assert.equal((await sendEarlyAccess(endpoint,{...payload,consent:false},token,{send})).confirmed,false)
  assert.equal((await sendEarlyAccess(endpoint,{...payload,website:'bot'},token,{send})).confirmed,false)
  assert.equal(calls,0)
})
test('network rejection and timeout cannot confirm receipt or replay token', async () => {
  let attempts=0
  const failed=await sendEarlyAccess(endpoint,payload,token,{send:async()=>{attempts++;throw Error('synthetic failure')}})
  assert.equal(failed.confirmed,false);assert.match(failed.message,/couldn’t confirm/);assert.equal(attempts,1)
  let aborted=false
  const result=await sendEarlyAccess(endpoint,payload,token,{send:async(_url,options)=>new Promise((_resolve,reject)=>{
    options.signal.addEventListener('abort',()=>{aborted=true;reject(Error('synthetic abort'))},{once:true})
  }),timeoutMs:5})
  assert.equal(aborted,true);assert.equal(result.confirmed,false);assert.match(result.message,/timed out/)
})
test('Turnstile session isolates generations, expiration, error and cancellation', async () => {
  const options=[], removed=[], tokens=[], statuses=[]
  const container={clientWidth:280,replaceChildren(){}}
  const api={render(_container,config){options.push(config);return 'id-'+options.length},remove(id){removed.push(id)}}
  const session=verificationSession(container,x=>tokens.push(x),x=>statuses.push(x),async()=>api)
  await session.open('dark')
  assert.equal(options[0].action,'subscribe');assert.equal(options[0].theme,'dark');assert.equal(options[0].size,'compact');assert.equal(options[0]['response-field'],false)
  options[0].callback('fixture-1');assert.equal(tokens.at(-1),'fixture-1')
  options[0]['expired-callback']();assert.equal(tokens.at(-1),'')
  options[0].callback('fixture-2');session.close();assert.equal(tokens.at(-1),'')
  options[0].callback('stale');assert.equal(tokens.at(-1),'')
  await session.open('light')
  assert.equal(options[1].theme,'light');options[1].callback('new');assert.equal(tokens.at(-1),'new')
  options[1]['error-callback']();assert.equal(tokens.at(-1),'')
  session.close();assert.deepEqual(removed,['id-1','id-2'])
})
test('closing before the async widget loads prevents stale render; failed script stays closed', async () => {
  let resolve, renders=0
  const tokens=[],statuses=[]
  const session=verificationSession({clientWidth:320,replaceChildren(){}},x=>tokens.push(x),x=>statuses.push(x),()=>new Promise(r=>resolve=r))
  const opening=session.open('light');session.close();resolve({render(){renders++;return'id'},remove(){}})
  await opening;assert.equal(renders,0);assert.equal(tokens.at(-1),'')
  const failed=verificationSession({clientWidth:320,replaceChildren(){}},x=>tokens.push(x),x=>statuses.push(x),async()=>{throw Error('offline')})
  await failed.open('dark');assert.equal(tokens.at(-1),'');assert.match(statuses.at(-1),/unavailable/)
})
