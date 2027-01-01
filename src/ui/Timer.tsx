import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { addToTraining, go, mark, remove, setCross, setOption, setSession, step } from '../actions'
import { algOf, caseTimes, infoOf } from '../cases'
import { face, isQuiet, letGo, press, release, stop, useClock } from '../clock'
import { caseBy, casesOf } from '../cube/cases'
import { Net } from '../cube/Net'
import { copyScramble } from '../copy'
import { host, isTouch, onHost, type Shape } from '../host'
import { clip, rounded, shown, target, worth, mean } from '../model/averages'
import { CROSS, eventBy } from '../model/events'
import type { Case, Solve } from '../model/types'
import { isShown, railParts } from '../parts'
import { showAverage } from '../search'
import { book, eventNow, fresh, get, line, lineId, notify, open, set, useSkip } from '../store'
import { useAccount } from '../sync/account'
import { newest, saysSync } from '../sync/says'
import { CasePicture, I, Moves, Press, Scramble, Skip } from './pieces'
import { Solves } from './Solves'

/** Writes the time as big as its length allows. */
function paint(element: HTMLElement, text: string, word = false) {
  element.textContent = text
  element.classList.toggle('word', word)
  element.style.setProperty('--n', String(Math.max(4.6, text.length - (text.match(/[.:]/g)?.length ?? 0) * 0.45 + (word ? 0.4 : 0.35))))
}

/** The scramble as large as its place allows, and the time below it. */
function fit(stage: HTMLElement) {
  const box = stage.querySelector<HTMLElement>('.scramble')!, text = box.querySelector('p')!, clock = stage.querySelector<HTMLElement>('.clock')!, app = stage.closest<HTMLElement>('.app')!
  if (!stage.clientHeight) return
  const { shape, big } = app.dataset, low = shape === 'flat' || shape === 'mini'
  const room = stage.clientHeight * (shape === 'phone' ? 0.36 : 0.3) - (low ? 8 : 56)
  let size = shape === 'mini' ? 17 : low ? 21 : big === 'true' ? 32 : shape === 'phone' ? 24 : 26
  do text.style.setProperty('--fs', `${size}px`); while (text.offsetHeight > room && --size > (low ? 11 : 14))
  clock.style.top = '0'
  const over = box.getBoundingClientRect().bottom + 6 - stage.querySelector('.time')!.getBoundingClientRect().top
  if (over > 0) clock.style.top = `${2 * over}px`
}

const CaseLine = ({ one }: { one: Case }) => (
  <>
    <Press className="tool" onClick={() => open({ kind: 'case', key: one.key })}><span className="small"><CasePicture one={one} tiny /></span><b>{one.name}</b></Press>
    <span className="alg"><Moves text={algOf(one)} /></span>
  </>
)

/** The one line under the time: what just happened, or what to do. */
function Say({ solve, scramble }: { solve?: Solve; scramble: { c?: string } | null }) {
  const { call, early, phase } = useClock(), s = useSkip(), account = useAccount(), now = line(s), touch = isTouch()
  const can = touch ? 'Hold anywhere, let go to start' : 'Hold space, let go to start'
  const say = (node: ReactNode) => <p className="say" role="status">{node}</p>
  if (phase === 'inspecting') return say(call && <><Skip mood={call === '12' ? 'worry' : 'idle'} /><span>{call === '12' ? '12 seconds, go!' : '8 seconds'}</span></>)
  if (s.trouble) return say(<><Skip mood="sorry" /><span>{s.trouble}</span></>)
  if (!s.focused && !touch) return say(<><Skip mood="sleep" /><span>Click here first, then space works.</span></>)
  if (early) return say(<><Skip mood="sleep" /><span>Hold until it turns green, then let go.</span></>)
  if (!isShown('say', s)) return null
  const key = scramble?.c
  if (!solve) {
    if (s.training && key) return say(s.peek ? <CaseLine one={caseBy(key)!} /> : <><span className="quiet">Which case is it?</span><Press className="tool" onClick={() => set({ peek: true })}><I n="eye" />Show me <kbd className="keys-only">H</kbd></Press></>)
    if (!now.solves.length && account.state === 'in') {
      if (account.first && account.sync !== 'synced') return say(<><Skip mood={account.sync === 'syncing' ? 'hop' : 'sleep'} /><span>{saysSync(account)}</span></>)
      const last = !s.training && newest()
      if (last) return say(<><Skip mood="sleep" /><span>Nothing here. Your last solve was in {last.place}.</span><Press className="tool" onClick={() => setSession(last.solve.s)}><b>Go there</b></Press></>)
    }
    return say(!now.solves.length && <><Skip mood="sleep" /><span>Nothing here yet. {can}.</span></>)
  }
  if (solve.p === 'dnf') return say(<><Skip mood="sorry" /><span>Shake it off. The next one is ready.</span></>)
  if (solve.c) return say(<CaseLine one={caseBy(solve.c)!} />)
  const { one, five, last } = s.result!, count = now.solves.length, ao5 = now.at(5)
  if (count > 5 && one !== null && worth(solve) < one) return say(<><Skip mood="flip" /><span><b>Your best yet</b>, by {clip(one - worth(solve))}</span></>)
  if (count > 9 && ao5 !== null && five !== null && ao5 < five) return say(<><Skip mood="hop" /><span><b>Best ao5 yet</b>, {rounded(ao5)}</span></>)
  if (s.event === '333' && !s.options.cross && !s.options.crossAsked && count > 20) {
    return say(
      <>
        <Skip colour="var(--green)" /><span>More than one cross colour?</span>
        <Press className="tool" onClick={() => { setOption('cross', true); notify(touch ? 'Tap the colour you started on, under the time' : 'Stop with its letter (W Y R O B G), or click it under the time') }}><b>Keep track of it</b></Press>
        <Press className="tool quiet" onClick={() => setOption('crossAsked', true)}>No</Press>
      </>,
    )
  }
  const gap = last !== null && Number.isFinite(last) ? worth(solve) - last : null
  return say(<span className="quiet">{target(now) || (gap !== null && `${clip(Math.abs(gap))} ${gap < 0 ? 'faster' : 'slower'} than the last`)}</span>)
}

const Averages = () => {
  useSkip((s) => s.version)
  const training = useSkip((s) => !!s.training)
  useSkip((s) => s.session)
  const now = line()
  if (!now.solves.length) return <div className="stats" />
  const best = now.best(1), values = now.solves.map(worth).filter(Number.isFinite)
  return (
    <div className="stats">
      {!training && (
        <>
          <Press className="whole" disabled={!best} onClick={() => best && open({ kind: 'solve', id: now.solves[best.end].id })}><span>best</span><b>{best ? clip(best.value) : '–'}</b></Press>
          <Press className="whole" onClick={() => go('times')}><span>mean</span><b>{values.length ? rounded(mean(values)) : '–'}</b></Press>
        </>
      )}
      {(training ? [5, 12] : [5, 12, 100]).map((size) => <Press key={size} onClick={() => showAverage(size)}><span>ao{size}</span><b>{rounded(now.at(size))}</b></Press>)}
    </div>
  )
}

function Table() {
  useSkip((s) => s.version)
  const now = line(), last = now.solves.at(-1)
  return (
    <table className="avg">
      <thead><tr><th><span hidden>Kind</span></th><th>Now</th><th>Best</th></tr></thead>
      <tbody>
        {[1, 3, 5, 12, 50, 100].map((size) => {
          const best = now.best(size)
          return (
            <tr key={size}>
              <td>{size === 1 ? 'Single' : size === 3 ? 'mo3' : `ao${size}`}</td>
              <td>{size === 1 ? (last ? shown(last) : '–') : <Press onClick={() => showAverage(size)}>{rounded(now.at(size))}</Press>}</td>
              <td><Press disabled={!best} onClick={() => best && (size === 1 ? open({ kind: 'solve', id: now.solves[best.end].id }) : showAverage(size, best.end))}>{best ? (size === 1 ? clip(best.value) : rounded(best.value)) : '–'}</Press></td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

/** The cases being trained, each with your time, and a way to add one more. */
function TrainingSet() {
  const s = useSkip(), pick = fresh(s.training, s)!, all = casesOf(pick.set), left = all.filter(({ id }) => !pick.ids.includes(id))
  const candidate = left.find(({ key }) => infoOf(key, s).state === 1) ?? left[0], result = s.result && book().get(s.result.id)
  const shownCase = result ? result.c : s.peek ? s.scramble?.c : undefined
  return (
    <div className="set">
      <header><h2>{pick.name} <span className="quiet">{pick.ids.length} of {all.length}</span></h2><Press className="tool" aria-label="Order of the cases" onClick={() => setOption('order', s.options.order === 'even' ? 'weak' : 'even')}>{s.options.order === 'even' ? 'Evenly' : 'Weak ones more'}</Press></header>
      <ul>
        {all.filter(({ id }) => pick.ids.includes(id)).map((one) => {
          const times = caseTimes(one.key).slice(-12).map(worth).filter(Number.isFinite)
          return <li key={one.key}><Press className={shownCase === one.key ? 'mini now' : 'mini'} onClick={() => open({ kind: 'case', key: one.key })}><CasePicture one={one} />{one.short}<small>{times.length ? rounded(mean(times)) : '–'}</small></Press></li>
        })}
        {left.length > 0 && <li><Press className="mini add" aria-label="Add a case" onClick={() => open({ kind: 'add' })}><I n="plus" />Add</Press></li>}
      </ul>
      {candidate && <div className="next"><CasePicture one={candidate} /><span>Learned the <b>{candidate.name}</b>?</span><Press className="soft" onClick={() => addToTraining(candidate.id)}>Add it</Press></div>}
    </div>
  )
}

function Rail({ shape }: { shape: Shape }) {
  const parts = railParts(useSkip(), shape), training = useSkip((s) => !!s.training), scramble = useSkip((s) => s.scramble), event = useSkip(eventNow), id = useSkip(lineId)
  if (!parts.length) return null
  return (
    <aside data-only={parts.length === 1 ? parts[0] : undefined} className={training ? 'rail train' : 'rail'} aria-label="This session">
      {parts.includes('set') && <TrainingSet />}
      {parts.includes('avg') && <Table />}
      {parts.includes('list') && <Solves key={id} few={shape === 'phone'} />}
      {parts.includes('net') && <div className="netbox"><Press aria-label="See the scramble larger" disabled={!scramble} onClick={() => open({ kind: 'net' })}><Net event={event} scramble={scramble?.scr ?? ''} /></Press></div>}
    </aside>
  )
}

/** Hold anywhere that isn't a button. Swipes on the time do what the keys do. */
function usePresses(stage: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => onHost((where) => {
    const quit = new AbortController(), options = { capture: true, signal: quit.signal }, fingers = new Set<number>()
    let from: [number, number] | null = null, stoppingUntil = 0
    const phase = () => useClock.getState().phase
    where.addEventListener('pointerdown', (e) => {
      const s = get()
      // While solving, anywhere stops it. The scramble is there to select and copy.
      const on = e.target as HTMLElement, mouse = e.pointerType === 'mouse'
      // A second hand lands a moment after the first.
      const stops = (phase() === 'solving' && !(mouse && !s.options.mouse)) || (stoppingUntil > 0 && isQuiet(e.timeStamp))
      stoppingUntil = stops ? Infinity : 0
      if (mouse && !s.options.mouse) return
      if (phase() === 'solving') { e.preventDefault(); return stop(e.timeStamp) }
      if (s.page !== 'timer' || s.check || s.sheets.length || s.bar !== null || e.button || !stage.current?.contains(on) || on.closest('button, .scramble')) return
      fingers.add(e.pointerId)
      from = [e.clientX, e.clientY]
      if (s.hands === 'two' && fingers.size < 2 && e.pointerType === 'touch') return
      if (!isQuiet(e.timeStamp)) press(e.timeStamp)
    }, options)
    const up = (e: PointerEvent) => { if (stoppingUntil) stoppingUntil = e.timeStamp + 300; if (fingers.delete(e.pointerId) || phase() === 'ready') release(e.timeStamp); from = null }
    where.addEventListener('pointerup', up, options)
    // The buttons for the solve show up under the finger that stopped it, and it would press them.
    where.addEventListener('click', (e) => { if (e.timeStamp < stoppingUntil) { e.preventDefault(); e.stopPropagation() } }, options)
    where.addEventListener('pointercancel', (e) => { fingers.delete(e.pointerId); letGo(); from = null }, options)
    where.addEventListener('pointermove', (e) => {
      if (!from || !fingers.size) return
      const dx = e.clientX - from[0], dy = e.clientY - from[1]
      if (Math.hypot(dx, dy) < 64) return
      from = null
      fingers.clear()
      letGo()
      if (phase() !== 'idle') return
      if (Math.abs(dx) > Math.abs(dy)) { step(dx < 0 ? 1 : -1); notify(dx < 0 ? 'Skipped' : 'Back one') }
      else if (line().solves.length) mark(dy < 0 ? '+2' : 'dnf')
    }, options)
    where.addEventListener('contextmenu', (e) => { const on = e.target as HTMLElement; if (stage.current?.contains(on) && !on.closest('.scramble')) e.preventDefault() }, options)
    return () => quit.abort()
  }), [stage])
}

export function Timer({ shape, size }: { shape: Shape; size: string }) {
  const stage = useRef<HTMLDivElement>(null), time = useRef<HTMLOutputElement>(null), idle = useClock((s) => s.phase === 'idle')
  const s = useSkip(), now = line(s), event = eventNow(s), { scramble } = s
  const solve = s.result ? book().get(s.result.id) : undefined, rest = solve ?? (s.training ? undefined : now.solves.at(-1)), text = rest ? shown(rest) : '0.00'
  usePresses(stage)
  useLayoutEffect(() => { face.show = (words, word) => { if (time.current) paint(time.current, words, word) } }, [])
  useLayoutEffect(() => { if (idle && time.current) paint(time.current, text) }, [idle, text])
  useLayoutEffect(() => {
    if (!stage.current) return
    const again = () => { if (stage.current && useClock.getState().phase === 'idle') fit(stage.current) }, watch = new (host() as unknown as typeof globalThis).ResizeObserver(again)
    again()
    watch.observe(stage.current)
    void document.fonts?.ready.then(again)
    return () => watch.disconnect()
  }, [scramble, shape, size, text])
  const long = (scramble?.scr.split(/\s+/).length ?? 0) > 45
  return (
    <section className="timer" aria-label="Timer">
      <div className="stage" ref={stage}>
        <div className="scramble">
          <p className={long ? 'long' : undefined}>{scramble ? <Scramble text={scramble.scr} /> : <span className="quiet">Mixing {s.training ? 'a case' : eventBy(event).name}…</span>}</p>
          <div className="steps">
            <Press className="tool" aria-label="Previous scramble" onClick={() => step(-1)}><I n="prev" /></Press>
            <Press className="tool" aria-label="Skip this scramble" onClick={() => step(1)}><span>Skip</span><I n="next" /></Press>
            <Press className="tool" aria-label="Copy the scramble" title="Copy the scramble" disabled={!scramble} onClick={copyScramble}><I n="copy" /></Press>
          </div>
        </div>
        <div className="clock">
          <output className="time" ref={time} aria-live="off" />
          <div className="after">
            {solve && isShown('after', s) && (
              <>
                <Press aria-pressed={!solve.p} onClick={() => mark('', solve)}>OK</Press>
                <Press aria-pressed={solve.p === '+2'} onClick={() => mark('+2', solve)}>+2</Press>
                <Press aria-pressed={solve.p === 'dnf'} onClick={() => mark('dnf', solve)}>DNF</Press>
                <Press aria-label="Delete this solve" onClick={() => remove(solve)}><I n="bin" /></Press>
                {s.options.cross && event.startsWith('333') && !s.training && <><hr />{CROSS.map(({ key, name, paint: colour }) => <Press key={key} className="cross" style={{ '--c': colour }} aria-pressed={solve.cross === key} aria-label={`${name} cross`} onClick={() => setCross(solve, key)}><i /></Press>)}</>}
              </>
            )}
          </div>
          <Say solve={solve} scramble={scramble} />
        </div>
        {isShown('stats', s) && <Averages />}
      </div>
      <Rail shape={shape} />
    </section>
  )
}
