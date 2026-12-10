// Proof-of-work solver for the early-access form. The API (vylnar-api, docs/early-access.md) issues a
// challenge SHA-256(salt + n) for a secret n in 0..maxnumber; the browser finds n. Self-hosted: no third party,
// no cookies. Pure functions, so they run in the Web Worker, on the main thread as a fallback, and in tests.

export interface Challenge {
  algorithm: string
  challenge: string
  maxnumber: number
  salt: string
  signature: string
}

export interface Solution {
  algorithm: string
  challenge: string
  number: number
  salt: string
  signature: string
}

export type Solver = (challenge: Challenge, signal?: AbortSignal) => Promise<Solution>

/** Hashes are requested in batches so SubtleCrypto can work in parallel and the abort signal stays responsive. */
const BATCH = 512
/** The API issues maxnumber = 200000. Anything far larger is not ours, so do not burn the user's CPU on it. */
const MAX_ACCEPTED = 5_000_000

const hex = (bytes: Uint8Array) => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')

export async function solveChallenge(
  challenge: Challenge,
  signal?: AbortSignal,
  subtle: Pick<SubtleCrypto, 'digest'> = globalThis.crypto.subtle,
): Promise<Solution> {
  const { algorithm, maxnumber, salt } = challenge
  if (algorithm !== 'SHA-256' || !Number.isInteger(maxnumber) || maxnumber < 0 || maxnumber > MAX_ACCEPTED) {
    throw new Error('unsupported challenge')
  }
  const encoder = new TextEncoder()
  for (let start = 0; start <= maxnumber; start += BATCH) {
    if (signal?.aborted) throw new Error('aborted')
    const end = Math.min(start + BATCH, maxnumber + 1)
    const digests = await Promise.all(
      Array.from({ length: end - start }, (_, i) => subtle.digest('SHA-256', encoder.encode(salt + (start + i)))),
    )
    for (let i = 0; i < digests.length; i++) {
      if (hex(new Uint8Array(digests[i])) === challenge.challenge) {
        return { algorithm, challenge: challenge.challenge, number: start + i, salt, signature: challenge.signature }
      }
    }
  }
  throw new Error('no solution')
}
