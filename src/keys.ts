/* The keyboard, and the browser's own back button. */
import { go, mark, remove, step, undo } from './actions'
import { cancel, letGo, press, release, stop, useClock } from './clock'
import { copyShown } from './copy'
import { host, onHost, isTouch } from './host'
import { CROSS } from './model/events'
import { flipBare } from './parts'
import { back, close, get, open, set, useSkip, type State } from './store'
import { checkKey } from './ui/speed'

const phase = () => useClock.getState().phase
/** Places and sheets that have a key of their own. */
const ANYWHERE: Record<string, () => void> = {
  t: () => go(get().page === 'times' ? 'timer' : 'times'), a: () => go(get().page === 'algs' ? 'timer' : 'algs'), e: () => open({ kind: 'what' }), s: () => open({ kind: 'settings' }), '?': () => open({ kind: 'keys' }), escape: () => go('timer'),
}
const ON_TIMER: Record<string, () => void> = {
  1: () => mark(''), 2: () => mark('+2'), 3: () => mark('dnf'), backspace: () => remove(), arrowleft: () => step(-1), arrowright: () => step(1), h: () => { if (get().training) set({ peek: true }) },
}

function down(e: KeyboardEvent) {
  const s = get(), key = e.key.toLowerCase(), command = e.ctrlKey || e.metaKey
  if (!s.ready || s.elsewhere) return
  if (phase() === 'solving') {
    e.preventDefault()
    if (e.repeat) return
    if (key === 'escape') return cancel()
    return stop(e.timeStamp, s.options.cross && !s.training && s.event.startsWith('333') && CROSS.some((one) => one.key === key) ? key : undefined)
  }
  if (key === 'escape' && phase() !== 'idle') return cancel()
  // Selected text is copied by the browser.
  if (command && key === 'c' && !e.altKey && !(e.target as HTMLElement).closest?.('input, textarea') && s.bar === null && !s.check && !String(host().getSelection() ?? '')) { e.preventDefault(); if (!e.repeat) copyShown(); return }
  // A dialog, or a field in it, has the keys.
  if (s.bar !== null || s.sheets.length || (e.target as HTMLElement).closest?.('input, textarea')) return
  if (s.check) return checkKey(e)
  if (command && key === 'z' && !e.shiftKey) { e.preventDefault(); return undo() }
  if ((key === '/' && !command) || (command && key === 'k')) { e.preventDefault(); if (phase() === 'idle') set({ bar: '' }); return }
  // With or without Ctrl, which some keyboards need to type it.
  if (e.key === '\\') { e.preventDefault(); if (phase() === 'idle' && !e.repeat) flipBare(); return }
  if (command || e.altKey) return
  if (key === ' ') {
    if (s.page !== 'timer') return
    e.preventDefault()
    ;(e.target as HTMLElement).blur?.()
    if (!e.repeat) press(e.timeStamp)
    return
  }
  if (phase() !== 'idle' || e.repeat) return
  const act = (s.page === 'timer' && ON_TIMER[key]) || ANYWHERE[key]
  if (act) { e.preventDefault(); act() }
}
function up(e: KeyboardEvent) {
  if (e.key !== ' ') return
  const s = get()
  if (s.page === 'timer' && !s.sheets.length && s.bar === null) e.preventDefault()
  release(e.timeStamp)
}

export function startKeys() {
  onHost((where) => {
    const quit = new AbortController(), { signal } = quit
    where.addEventListener('keydown', down, { signal })
    where.addEventListener('keyup', up, { signal })
    // Beside a video the keys go to the video, so the timer says when it isn't listening.
    where.addEventListener('blur', () => { letGo(); set({ focused: false }) }, { signal })
    where.addEventListener('focus', () => set({ focused: true }), { signal })
    set({ focused: where.document.hasFocus() || isTouch() })
    return () => quit.abort()
  })
}

/*
 * The back button or gesture closes what is open instead of leaving. While anything is open there
 * is one extra step in the history to go back from.
 */
const opened = (s: State) => (s.bar !== null ? close : s.sheets.length ? back : s.check ? () => set({ check: null }) : s.page !== 'timer' ? () => go('timer') : null)
export function startBack() {
  let extra = history.state?.skip === 'open', leaving = false, waiting = false
  const settle = () => {
    if (leaving) return
    const some = !!opened(get())
    if (some && !extra) { history.pushState({ skip: 'open' }, ''); extra = true }
    else if (!some && extra) { leaving = true; history.back() }
  }
  addEventListener('popstate', () => {
    extra = false
    if (leaving) leaving = false; else opened(get())?.()
    settle()
  })
  // After everything one action does, so moving from one sheet to the next changes nothing.
  useSkip.subscribe(() => { if (waiting) return; waiting = true; queueMicrotask(() => { waiting = false; settle() }) })
  settle()
}
