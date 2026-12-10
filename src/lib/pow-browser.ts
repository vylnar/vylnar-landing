// Browser glue: solve in a dedicated Web Worker (same origin, no network), and fall back to the main
// thread, which yields between batches, when workers are unavailable.
import { solveChallenge } from './pow.ts'
import type { Challenge, Solution, Solver } from './pow.ts'

export const solveInWorker: Solver = (challenge: Challenge, signal?: AbortSignal) =>
  new Promise<Solution>((resolve, reject) => {
    let worker: Worker
    try {
      worker = new Worker(new URL('./pow.worker.ts', import.meta.url), { type: 'module' })
    } catch {
      solveChallenge(challenge, signal).then(resolve, reject)
      return
    }
    const stop = () => { signal?.removeEventListener('abort', onAbort); worker.terminate() }
    const onAbort = () => { stop(); reject(new Error('aborted')) }
    signal?.addEventListener('abort', onAbort, { once: true })
    worker.onmessage = (event: MessageEvent<{ solution: Solution | null }>) => {
      stop()
      if (event.data.solution) resolve(event.data.solution)
      else reject(new Error('no solution'))
    }
    worker.onerror = () => {
      stop()
      solveChallenge(challenge, signal).then(resolve, reject)
    }
    worker.postMessage(challenge)
  })
