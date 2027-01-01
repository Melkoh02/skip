/*
 * Skip runs in one window at a time. Two timers would both start on space, and both would save.
 * The window that has the lock keeps it until it closes or reloads.
 */
const NAME = 'skip-window'
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(NAME)

function hold(wait: number): Promise<boolean> {
  return new Promise((resolve) => {
    navigator.locks.request(NAME, { signal: AbortSignal.timeout(wait) }, () => {
      channel?.addEventListener('message', () => location.reload())
      resolve(true)
      return new Promise(() => {})
    }).catch(() => resolve(false))
  })
}

/** False when Skip is open in another window. Taking over makes that one let go. */
export function claimWindow(takeOver = false): Promise<boolean> {
  if (!navigator.locks) return Promise.resolve(true)
  // A moment, because a page that reloads holds on to it a little longer.
  const waiting = hold(takeOver ? 10_000 : 800)
  if (takeOver) channel?.postMessage('take over')
  return waiting
}
