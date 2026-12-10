// Web Worker: solves one proof-of-work challenge off the main thread (see pow.ts).
import { solveChallenge } from './pow.ts'
import type { Challenge } from './pow.ts'

const worker = self as unknown as {
  onmessage: ((event: { data: Challenge }) => void) | null
  postMessage: (message: unknown) => void
}

worker.onmessage = async event => {
  try {
    worker.postMessage({ solution: await solveChallenge(event.data) })
  } catch {
    worker.postMessage({ solution: null })
  }
}
