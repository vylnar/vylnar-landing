// Only a 202 confirms receipt. A lost response can leave receipt unknown; retry is safe for duplicates.
//
// Spam protection: the API wants a solved proof-of-work challenge with every signup (vylnar-api
// docs/early-access.md). The form fetches one from <endpoint>/challenge, solves it in a Web Worker and
// sends the answer as `pow`. No third party, no cookies. If the API says the challenge expired or was
// already used, the form fetches a fresh one and tries once more.
import type { Challenge, Solution, Solver } from './pow.ts'

export const earlyAccessPlatforms = ['macos', 'windows', 'linux'] as const
export type EarlyAccessPlatform = typeof earlyAccessPlatforms[number]

export interface EarlyAccessPayload {
  email: string
  consent: boolean
  consent_version: 'early-access-v2'
  website: string
  platforms: EarlyAccessPlatform[]
}

export function earlyAccessPayload(email: string, consent: boolean, website: string, platforms: readonly string[]): EarlyAccessPayload {
  const selected = earlyAccessPlatforms.filter(platform => platforms.includes(platform))
  if (selected.length === 0 || selected.length !== platforms.length) throw Error('Invalid platform selection')
  return { email, consent, consent_version: 'early-access-v2', website, platforms: selected }
}

export interface SignupResult {
  confirmed: boolean
  message: string
  focusEmail?: boolean
}

export interface SendOptions {
  /** Network transport, injectable for tests. */
  send?: typeof fetch
  /** Per-request timeout, for the challenge request and for the signup request. */
  timeoutMs?: number
  /** Solves a challenge, normally in a Web Worker. */
  solve: Solver
  /** Upper bound for solving one challenge. */
  solveTimeoutMs?: number
}

const failed = (message: string, focusEmail = false): SignupResult => ({ confirmed: false, message, focusEmail })

/** Error codes of the API's JSON bodies. */
const RETRYABLE = new Set(['pow_expired', 'pow_replayed'])

export function signupResult(status: number, code = ''): SignupResult {
  switch (status) {
    case 202: return { confirmed: true, message: 'Thank you. Your early access request was received.' }
    case 400:
      if (code === 'pow_required') return failed('We couldn’t verify your request. Please reload the page and try again.')
      return failed('Check your email address, selected platforms and consent, then try again.', true)
    case 403:
      if (RETRYABLE.has(code)) return failed('The security check expired. Please try again.')
      if (code === 'pow_invalid') return failed('We couldn’t verify your request. Please reload the page and try again.')
      return failed('We couldn’t accept your request from this page. Please try again from vylnar.app.')
    case 413: return failed('The request is too large. Check your email address and try again.', true)
    case 415: return failed('We couldn’t send your request. Please reload the page and try again.')
    case 429: return failed('Too many requests. Try again in a minute.')
    case 503: return failed('Early access is temporarily unavailable. Please try again later.')
    default: return failed('We couldn’t confirm your request. Please try again.')
  }
}

async function errorCode(response: Response): Promise<string> {
  try {
    const body = await response.json()
    return typeof body?.error === 'string' ? body.error : ''
  } catch {
    return ''
  }
}

function isChallenge(value: unknown): value is Challenge {
  const c = value as Challenge
  return typeof c === 'object' && c !== null && typeof c.algorithm === 'string' && typeof c.challenge === 'string' &&
    typeof c.maxnumber === 'number' && typeof c.salt === 'string' && typeof c.signature === 'string'
}

export async function sendEarlyAccess(endpoint: string, payload: EarlyAccessPayload, options: SendOptions): Promise<SignupResult> {
  const { send = fetch, timeoutMs = 10000, solve, solveTimeoutMs = 60000 } = options
  const request = async (url: string, init: RequestInit) => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      return await send(url, { ...init, mode: 'cors', credentials: 'omit', redirect: 'error', signal: controller.signal })
    } catch (error) {
      throw controller.signal.aborted ? new Error('timeout') : error
    } finally {
      clearTimeout(timer)
    }
  }
  const solved = async (): Promise<Solution | SignupResult> => {
    const response = await request(endpoint + '/challenge', { method: 'GET' })
    if (response.status !== 200) return signupResult(response.status, await errorCode(response))
    const challenge: unknown = await response.json()
    if (!isChallenge(challenge)) throw new Error('malformed challenge')
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), solveTimeoutMs)
    try {
      return await solve(challenge, controller.signal)
    } finally {
      clearTimeout(timer)
    }
  }
  try {
    for (let attempt = 0; ; attempt++) {
      const pow = await solved()
      if ('confirmed' in pow) return pow
      const response = await request(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...payload, pow }),
      })
      const code = response.status === 202 ? '' : await errorCode(response)
      if (attempt === 0 && response.status === 403 && RETRYABLE.has(code)) continue
      return signupResult(response.status, code)
    }
  } catch (error) {
    return failed((error as Error).message === 'timeout'
      ? 'The request timed out. We couldn’t confirm receipt. Please try again.'
      : 'We couldn’t confirm your request. Please try again.')
  }
}
