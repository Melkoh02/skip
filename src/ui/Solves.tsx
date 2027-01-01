/* The list of solves, beside the timer and on the Times page. */
import { memo, useDeferredValue, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { mark, remove } from '../actions'
import { caseBy } from '../cube/cases'
import { shown } from '../model/averages'
import { crossBy } from '../model/events'
import { arranged, type Order } from '../model/find'
import type { Solve } from '../model/types'
import { line, lineId, open, set, useSkip } from '../store'
import { CasePicture, I, Press, Seg } from './pieces'

/** Rows above and below what is in sight. */
const SPARE = 12
/** What fits under the timer on a phone. */
const FEW = 6

const Row = memo(function Row({ solve, n, best, cross, fresh }: { solve: Solve; n: number; best: boolean; cross: boolean; fresh: boolean }) {
  const one = solve.c ? caseBy(solve.c) : undefined, colour = cross ? crossBy(solve.cross) : undefined
  return (
    <li data-new={fresh || undefined} className={best ? 'best' : undefined}>
      <Press className="open" onClick={() => open({ kind: 'solve', id: solve.id })}>
        <span className="n">{n}</span>
        <b>{shown(solve)}</b>
        <small>{one && <><CasePicture one={one} tiny />{one.short}</>}{solve.note && <><I n="note" /><em>{solve.note}</em></>}</small>
        {cross && <i className="dot" data-none={!colour || undefined} style={{ '--c': colour?.paint }} title={colour && `${colour.name} cross`} />}
      </Press>
      <Press className="act" aria-pressed={solve.p === '+2'} aria-label={`+2 for solve ${n}`} onClick={() => mark('+2', solve)}>+2</Press>
      <Press className="act" aria-pressed={solve.p === 'dnf'} aria-label={`DNF for solve ${n}`} onClick={() => mark('dnf', solve)}>DNF</Press>
      <Press className="act" aria-label={`Delete solve ${n}`} onClick={() => remove(solve)}><I n="bin" /></Press>
    </li>
  )
})

/** Which rows are in sight. All of them have their place, so the scroll bar goes to any of them at once. */
function useSight(count: number) {
  const list = useRef<HTMLOListElement>(null), [{ first, last, tall }, setSight] = useState({ first: 0, last: 40, tall: 34 })
  useLayoutEffect(() => {
    const ol = list.current!
    let scroller: HTMLElement = ol.parentElement!
    // On a narrow window the whole page scrolls, and not the list.
    while (scroller.parentElement && !/auto|scroll/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement
    const look = () => {
      const tall = ol.firstElementChild?.getBoundingClientRect().height || 34, above = scroller.getBoundingClientRect().top - ol.getBoundingClientRect().top
      const first = Math.max(0, Math.min(count - 1, Math.floor(above / tall)) - SPARE), last = Math.min(count, Math.max(0, Math.ceil((above + scroller.clientHeight) / tall)) + SPARE)
      setSight((was) => (was.first === first && was.last === last && was.tall === tall ? was : { first, last, tall }))
    }
    look()
    scroller.addEventListener('scroll', look, { passive: true })
    const watch = new ResizeObserver(look)
    watch.observe(scroller)
    return () => { scroller.removeEventListener('scroll', look); watch.disconnect() }
  }, [count])
  return { list, first, last, tall }
}

/** The newest first, unless `places` says which ones and in what order. */
export function Solves({ few, places }: { few?: boolean; places?: number[] | null }) {
  useSkip((s) => s.version)
  const cross = useSkip((s) => s.options.cross && !s.training)
  const now = line(), { solves } = now, best = now.best(1)?.end, count = places ? places.length : few ? Math.min(FEW, solves.length) : solves.length
  const made = useSkip((s) => s.result?.id)
  const { list, first, last, tall } = useSight(count), rows = []
  for (let i = few ? 0 : first; i < (few ? count : Math.min(last, count)); i++) {
    const at = places ? places[i] : solves.length - 1 - i, solve = solves[at]
    if (solve) rows.push(<Row key={solve.id} solve={solve} n={at + 1} best={at === best} cross={cross} fresh={solve.id === made} />)
  }
  return <div className="list"><ol ref={list} style={{ '--digits': String(solves.length).length, ...(!few && { height: count * tall, paddingTop: first * tall }) }}>{rows}</ol></div>
}

const FLIP: Record<Order, Order> = { new: 'old', old: 'new', fast: 'slow', slow: 'fast' }
const NAMES: Record<Order, string> = { new: 'Newest', old: 'Oldest', fast: 'Fastest', slow: 'Slowest' }
/** All solves of a session, with a field to find some of them. */
export function History() {
  const version = useSkip((s) => s.version), id = useSkip(lineId), find = useSkip((s) => s.find)
  // What was typed for one session means nothing in another.
  const text = find.line === id ? find.text : '', late = useDeferredValue(text), [order, setOrder] = useState<Order>('new')
  const { solves } = line(), box = useRef<HTMLDivElement>(null)
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- the list changes in place, and then `version` goes up
  const places = useMemo(() => arranged(solves, late, order), [solves, version, late, order])
  const started = useRef(false)
  useLayoutEffect(() => {
    const top = box.current!, page = top.closest('.times')
    // From the search bar, or after scrolling down: the first one found is what to see.
    if (started.current ? page && top.getBoundingClientRect().top < page.getBoundingClientRect().top : late) top.scrollIntoView({ block: 'start' })
    started.current = true
  }, [late, order])
  const byTime = order === 'fast' || order === 'slow'
  // Pressing the one that is on turns it around, and the arrow says so.
  const turn = <>{NAMES[order]}<span className="turn" data-up={order === 'old' || order === 'slow' || undefined}><I n="down" /></span></>
  const type = (text: string) => set({ find: { line: id, text } })
  return (
    <div className="history" ref={box}>
      <div className="finding">
        <label className="field"><I n="find" /><input value={text} onChange={(e) => type(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); if (text) type(''); else e.currentTarget.blur() } }} placeholder="Time, #number, date, note" aria-label="Find solves" autoComplete="off" autoCapitalize="off" spellCheck={false} enterKeyHint="search" />{text && <Press className="tool" aria-label="Clear" onClick={() => type('')}><I n="x" /></Press>}</label>
        <Seg label="Order" value={byTime ? 'time' : 'date'} list={[['date', byTime ? NAMES.new : turn], ['time', byTime ? turn : NAMES.fast]]} onPick={(by) => setOrder((by === 'time') === byTime ? FLIP[order] : by === 'time' ? 'fast' : 'new')} />
      </div>
      {late && <p className="quiet found" role="status">{places?.length ? `${places.length.toLocaleString('en')} of ${solves.length.toLocaleString('en')}` : 'None. Try 12.3, <10, #100, aug 2026, a comment or some moves.'}</p>}
      <Solves key={`${id} ${late} ${order}`} places={places} />
    </div>
  )
}
