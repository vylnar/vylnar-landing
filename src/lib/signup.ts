export const earlyAccessPlatforms = ['macos', 'windows', 'linux'] as const
export type EarlyAccessPlatform = typeof earlyAccessPlatforms[number]

// Only a 202 confirms receipt. A lost response can leave receipt unknown; retry is safe for duplicates.
export interface EarlyAccessPayload {
  email: string
  consent: boolean
  consent_version: 'early-access-v2'
  website: string
  platforms: EarlyAccessPlatform[]
}

export function earlyAccessPayload(email: string, consent: boolean, website: string, platforms: readonly string[]): EarlyAccessPayload {
  const selected = earlyAccessPlatforms.filter(platform => platforms.includes(platform))
  // Fail closed for an empty selection or unexpected values; do not silently widen a request.
  if (selected.length === 0 || selected.length !== platforms.length) throw Error('Invalid platform selection')
  return { email, consent, consent_version: 'early-access-v2', website, platforms: selected }
}

export interface SignupResult {
  confirmed: boolean
  message: string
  focusEmail?: boolean
}

const failed = (message: string, focusEmail = false): SignupResult => ({ confirmed: false, message, focusEmail })

export function signupResult(status: number): SignupResult {
  switch (status) {
    case 202: return { confirmed: true, message: 'Thank you. Your early access request was received.' }
    case 400: return failed('Check your email address, selected platforms and consent, then try again.', true)
    case 403: return failed('We couldn’t accept your request from this page. Please try again from vylnar.app.')
    case 413: return failed('The request is too large. Check your email address and try again.', true)
    case 415: return failed('We couldn’t send your request. Please reload the page and try again.')
    case 429: return failed('Too many requests. Try again in a minute.')
    case 503: return failed('Early access is temporarily unavailable. Please try again later.')
    default: return failed('We couldn’t confirm your request. Please try again.')
  }
}

export async function sendEarlyAccess(
  endpoint: string,
  payload: EarlyAccessPayload,
  send: typeof fetch = fetch,
  timeoutMs = 10000,
): Promise<SignupResult> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await send(endpoint, {
      method: 'POST', mode: 'cors', credentials: 'omit', redirect: 'error', signal: controller.signal,
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    })
    return signupResult(response.status)
  } catch {
    return failed(controller.signal.aborted
      ? 'The request timed out. We couldn’t confirm receipt. Please try again.'
      : 'We couldn’t confirm your request. Please try again.')
  } finally {
    clearTimeout(timer)
  }
}
