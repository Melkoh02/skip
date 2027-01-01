import { useLayoutEffect, useRef, useState } from 'react'
import { go } from './actions'
import { useClock } from './clock'
import { comeBack, isTouch, onHost, shapeOf } from './host'
import { eventBy } from './model/events'
import { fresh, get, nameOf, open, set, useSkip, type Page, type State } from './store'
import { useAccount } from './sync/account'
import { Algs } from './ui/Algs'
import { Bar } from './ui/Bar'
import { Check } from './ui/Check'
import { useLeaving } from './ui/leave'
import { I, Logo, Press, Skip } from './ui/pieces'
import { Sheets } from './ui/Sheets'
import { Timer } from './ui/Timer'
import { Times } from './ui/Times'
import { flipBare, railParts } from './parts'

const PLACES: [Page, string][] = [['timer', 'Timer'], ['times', 'Times'], ['algs', 'Algorithms']]

/** The size of the window the app is in, and whether it is touched. */
function useShape() {
  const [now, setNow] = useState({ w: innerWidth, h: innerHeight, touch: isTouch() })
  useLayoutEffect(() => onHost((where) => {
    const look = () => { const touch = isTouch(); where.document.documentElement.toggleAttribute('data-touch', touch); setNow({ w: where.innerWidth, h: where.innerHeight, touch }) }, quit = new AbortController()
    look()
    where.addEventListener('resize', look, { signal: quit.signal })
    matchMedia('(pointer: coarse)').addEventListener('change', look, { signal: quit.signal })
    return () => quit.abort()
  }), [])
  return now
}

type Told = NonNullable<State['toast']>
const Toast = () => { const toast = useSkip((s) => s.toast); return toast && <OneToast key={toast.n} toast={toast} /> }
function OneToast({ toast }: { toast: Told }) {
  const box = useRef<HTMLDivElement>(null)
  // The next one takes its place without waiting.
  useLeaving(box, () => !get().toast)
  useLayoutEffect(() => {
    // Last one opened is on top, also above a sheet.
    box.current?.showPopover?.()
    const timer = setTimeout(() => set((s) => (s.toast === toast ? { toast: null } : s)), toast.name ? 6000 : 2800)
    return () => clearTimeout(timer)
  }, [toast])
  return <div className="toast" popover="manual" role="status" ref={box}><span>{toast.text}</span>{toast.name && <Press className="soft" onClick={() => { set({ toast: null }); toast.act?.() }}>{toast.name}</Press>}</div>
}

function You() {
  const { state, sync } = useAccount(), waiting = state === 'in' && sync !== 'synced' && sync !== 'syncing'
  return <Press className="tool" aria-label={state === 'in' ? (waiting ? 'Account: changes are waiting' : sync === 'syncing' ? 'Account: syncing' : 'Account: synced') : 'You: account and settings'} data-busy={(state === 'in' && sync === 'syncing') || undefined} onClick={() => open({ kind: 'you' })}><I n={state === 'in' ? 'cloud' : 'you'} />{waiting && <i />}</Press>
}

export function App() {
  const { w, h, touch } = useShape(), shape = shapeOf(w, h, touch), phase = useClock((c) => c.phase), s = useSkip(), training = fresh(s.training, s), bare = s.bare && s.page === 'timer' && !s.check
  const find = (name?: string) => <Press className={name ? 'find' : 'tool find'} aria-label="Search and commands" onClick={() => set({ bar: '' })}><I n="find" />{name ? <span>{name}</span> : <kbd className="keys-only">/</kbd>}</Press>
  if (!s.ready) return <div className="app" data-shape={shape} />
  return (
    <>
      <div className="app" data-shape={shape} data-page={s.page} data-phase={phase} data-hands={touch ? s.hands : 'one'} data-slim={w < 430 && !touch} data-big={w >= 1500 && h > 800} data-touch={touch || undefined} data-bare={bare || undefined} data-rail={railParts(s, shape).length ? undefined : 'none'}>
        <div className="brand">
          <Press className="logo" aria-label="Skip: back to the timer" onClick={() => go('timer')}><Logo /></Press>
          <Press className="what" aria-haspopup="dialog" onClick={() => open({ kind: 'what' })}>{training ? <><span>{training.name}</span><small>{training.ids.length} {training.set}</small></> : <><span>{eventBy(s.event).name}</span><small>{nameOf(s.session, s.sessions)}</small></>}<I n="down" /></Press>
        </div>
        <nav className="places" aria-label="Places">
          {PLACES.map(([page, name]) => <Press key={page} aria-current={s.page === page ? 'page' : undefined} aria-label={name} onClick={() => go(page)}><I n={page} /><span>{name}</span></Press>)}
          {find('Search')}
        </nav>
        <div className="tools">{find()}<You /></div>
        <main inert={!!s.check}>{s.page === 'timer' ? <Timer shape={shape} size={`${w} ${h}`} /> : s.page === 'times' ? <Times /> : <Algs />}</main>
        {bare && touch && <Press className="tool unbare" aria-label="Bring everything back" onClick={flipBare}><I n="eye" /></Press>}
        {s.check && <Check />}
      </div>
      {s.bar !== null && <Bar />}
      <Sheets />
      <Toast />
    </>
  )
}

/** What is left in the page when the timer is somewhere else. */
export function Away({ onTakeOver }: { onTakeOver: () => void }) {
  const { elsewhere, small } = useSkip()
  if (elsewhere) {
    return <section className="taken"><Skip mood="sleep" /><h2>Skip is open in another window</h2><p>Two timers would both start on space. Your solves are safe, and this window picks up where the other one is.</p><Press className="primary" onClick={onTakeOver}>Use it here</Press></section>
  }
  return small && <section className="taken"><Skip mood="hop" /><h2>Skip is in the small window</h2><p>It stays on top of everything else. Close it, or bring it back here.</p><Press className="primary" onClick={comeBack}>Bring it back</Press></section>
}
