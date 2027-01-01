/*
 * Skip runs in one window at a time. Two timers would both start on space, and both would save.
 * The window that has the lock keeps it until it closes or reloads.
 */
const NAME = 'skip-window'
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(NAME)

function hold(wait: number): Promise<boolean> {
  const quit = new AbortController(), named = (locks?: LockInfo[]) => !!locks?.some(({ name }) => name === NAME)
  // A slow browser can take longer to hand out a free lock, so look who has it before giving up.
  const look = async () => {
    const { held, pending } = await navigator.locks.query()
    if (!named(pending)) return
    if (named(held)) quit.abort(); else setTimeout(look, 200)
  }
  return new Promise((resolve) => {
    navigator.locks.request(NAME, { signal: quit.signal }, () => {
      channel?.addEventListener('message', () => location.reload())
      resolve(true)
      return new Promise(() => {})
    }).catch(() => resolve(false))
    setTimeout(look, wait)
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
