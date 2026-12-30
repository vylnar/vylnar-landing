import { sourceDomain } from './subscription-config.ts'

export const earlyAccessPlatforms = ['macos', 'windows', 'linux'] as const
export type EarlyAccessPlatform = typeof earlyAccessPlatforms[number]
export interface EarlyAccessPayload {
  email: string
  domain: typeof sourceDomain
  slugs: EarlyAccessPlatform[]
  consent: true
  consent_version: 'early-access-v2'
  website: ''
}
export function earlyAccessPayload(email: string, consent: boolean, website: string, platforms: readonly string[]): EarlyAccessPayload {
  const selected = earlyAccessPlatforms.filter(platform => platforms.includes(platform))
  if (selected.length === 0 || selected.length !== platforms.length) throw Error('Invalid platform selection')
  if (!consent) throw Error('Consent required')
  if (website !== '') throw Error('Verification failed')
  return { email, domain: sourceDomain, slugs: selected, consent: true, consent_version: 'early-access-v2', website: '' }
}
export interface SignupResult { confirmed: boolean; message: string; focusEmail?: boolean }
export interface SendOptions { send?: typeof fetch; timeoutMs?: number }
const failed = (message: string, focusEmail = false): SignupResult => ({ confirmed: false, message, focusEmail })

// No error response reveals whether this email has already subscribed. A 202
// confirms receipt (including duplicates); a lost response leaves receipt unknown.
export function signupResult(status: number): SignupResult {
  switch (status) {
    case 202: return { confirmed: true, message: 'Thank you. Your early access request was received.' }
    case 400: return failed('Check your email address, selected platforms and consent, then try again.', true)
    case 403: return failed('We couldn’t accept your request. Please verify again from vylnar.app.')
    case 413: return failed('The request is too large. Check your email address and try again.', true)
    case 415: return failed('We couldn’t send your request. Please reload the page and try again.')
    case 429: return failed('Too many requests. Try again in a minute.')
    case 503: return failed('Early access is temporarily unavailable. Please try again later.')
    default: return failed('We couldn’t confirm your request. Please try again.')
  }
}
export async function sendEarlyAccess(endpoint: string, payload: EarlyAccessPayload, token: string, { send = fetch, timeoutMs = 10000 }: SendOptions = {}): Promise<SignupResult> {
  // One Turnstile token authorizes one atomic batch. Never retry a consumed token.
  if (!token || token.length > 2048 || !payload.consent || payload.website !== '') return failed('Please complete the verification again.')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await send(endpoint, {
      method: 'POST', mode: 'cors', credentials: 'omit', redirect: 'error',
      headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
      body: JSON.stringify({ ...payload, turnstileToken: token }),
    })
    return signupResult(response.status)
  } catch {
    return failed(controller.signal.aborted
      ? 'The request timed out. We couldn’t confirm receipt. Please try again.'
      : 'We couldn’t confirm your request. Please try again.')
  } finally { clearTimeout(timer) }
}
