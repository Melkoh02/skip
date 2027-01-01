import { afterEach, beforeEach, expect, it, vi } from 'vitest'

/** Locks like the browser's, that take a while to answer. */
function slowLocks(delay: number, heldByOther: boolean) {
  let mine = false
  return {
    request: (_: string, { signal }: { signal: AbortSignal }, work: () => unknown) => new Promise((_done, reject) => {
      signal.addEventListener('abort', () => { if (!mine) reject(new Error('aborted')) })
      if (!heldByOther) setTimeout(() => { if (signal.aborted) return; mine = true; work() }, delay)
    }),
    query: async () => ({ held: heldByOther || mine ? [{ name: 'skip-window' }] : [], pending: mine ? [] : [{ name: 'skip-window' }] }),
  }
}
const claim = async (delay: number, heldByOther: boolean, takeOver = false) => {
  vi.stubGlobal('navigator', { locks: slowLocks(delay, heldByOther) })
  const { claimWindow } = await import('./window')
  let answer: boolean | null = null
  void claimWindow(takeOver).then((got) => { answer = got })
  return () => answer
}
beforeEach(() => {
  vi.resetModules()
  vi.useFakeTimers()
  // The fake clock doesn't drive this one by itself.
  vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => { const quit = new AbortController(); setTimeout(() => quit.abort(), ms); return quit.signal })
})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

it('starts at once when no other window has Skip', async () => {
  const answer = await claim(5, false)
  await vi.advanceTimersByTimeAsync(10)
  expect(answer()).toBe(true)
})
it('waits for a slow browser instead of blaming another window', async () => {
  const answer = await claim(3000, false)
  await vi.advanceTimersByTimeAsync(2500)
  expect(answer()).toBeNull()
  await vi.advanceTimersByTimeAsync(1000)
  expect(answer()).toBe(true)
})
it('says so when another window has Skip', async () => {
  const answer = await claim(0, true)
  await vi.advanceTimersByTimeAsync(700)
  expect(answer()).toBeNull()
  await vi.advanceTimersByTimeAsync(200)
  expect(answer()).toBe(false)
})
