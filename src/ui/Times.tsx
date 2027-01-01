import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { go, setOption } from '../actions'
import { isTouch } from '../host'
import { clip, mean, rounded, shown, worth, type Timeline } from '../model/averages'
import { CROSS } from '../model/events'
import { showAverage } from '../search'
import { line, notify, open, set, useSkip } from '../store'
import { Press, Seg, Skip } from './pieces'
import { History } from './Solves'

const LEFT = 34, UNDER = 22
/** More dots than this can't be told apart. */
const MOST = 700

function Chart({ now, span }: { now: Timeline; span: number }) {
  const svg = useRef<SVGSVGElement>(null), [{ w, h }, setSize] = useState({ w: 0, h: 0 }), [probe, setProbe] = useState<number | null>(null)
  useLayoutEffect(() => {
    const measure = () => { const { clientWidth, clientHeight } = svg.current!; setSize({ w: clientWidth, h: clientHeight }) }, watch = new ResizeObserver(measure)
    measure()
    watch.observe(svg.current!)
    return () => watch.disconnect()
  }, [])
  const { solves } = now, from = Math.max(0, solves.length - span), count = solves.length - from
  const values = solves.slice(from).map(worth), finite = values.filter(Number.isFinite).sort((a, b) => a - b)
  // One forgotten timer shouldn't flatten everything else.
  const usual = finite[Math.floor(finite.length * 0.98)] ?? 0, slowest = finite.at(-1) ?? 0, top = slowest > usual * 2 ? usual * 1.15 : slowest
  const low = Math.floor((finite[0] ?? 0) / 1000), high = Math.max(low + 1, Math.ceil(top / 1000)), step = Math.max(1, Math.ceil((high - low) / 5))
  const x = (i: number) => LEFT + 6 + (i / Math.max(1, count - 1)) * (w - LEFT - 12), y = (ms: number) => 8 + ((high * 1000 - Math.min(ms, high * 1000)) / ((high - low) * 1000)) * (h - UNDER - 12)
  const every = Math.ceil(count / MOST), lines = []
  for (let s = low; s <= high; s += step) lines.push(s)
  const isBest = (i: number) => now.best(1, from + i)?.end === from + i
  const path = values.map((_, i) => [i, now.at(12, from + i)] as const).filter(([i, ms]) => ms !== null && Number.isFinite(ms) && (i % every === 0 || i === count - 1)).map(([i, ms]) => `${x(i).toFixed(1)},${y(ms!).toFixed(1)}`).join(' ')
  const last = now.at(12)
  const find = (e: PointerEvent) => setProbe(Math.max(0, Math.min(count - 1, Math.round(((e.nativeEvent.offsetX - LEFT - 6) / (w - LEFT - 12)) * (count - 1)))))
  const label = probe !== null && solves[from + probe] ? `${shown(solves[from + probe])}${now.at(12, from + probe) === null ? '' : `   ao12 ${rounded(now.at(12, from + probe))}`}` : '', width = label.length * 7 + 16
  return (
    <svg ref={svg} className="chart" viewBox={`0 0 ${w || 1} ${h || 1}`} role="img" aria-label="Your times and ao12 over time" onPointerMove={find} onPointerLeave={() => setProbe(null)} onClick={() => { if (probe !== null && !isTouch()) open({ kind: 'solve', id: solves[from + probe].id }) }}>
      {w > 0 && (
        <>
          {lines.map((s) => <g key={s}><line x1={LEFT} x2={w} y1={y(s * 1000)} y2={y(s * 1000)} stroke="#262626" /><text x={LEFT - 8} y={y(s * 1000) + 4} textAnchor="end">{s >= 60 ? clip(s * 1000).slice(0, -3) : s}</text></g>)}
          {values.map((ms, i) => { const best = isBest(i); return Number.isFinite(ms) && (best || i % every === 0) && <circle key={i} cx={x(i)} cy={y(ms)} r={best ? 4.5 : count > 300 ? 1.7 : 2.4} fill={best ? 'var(--yellow)' : '#6f6f6f'} /> })}
          <polyline points={path} stroke="#f2f2f2" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
          <text x={LEFT + 6} y={h - 2}><tspan fill="#8f8f8f">●</tspan> Single <tspan dx="8" fill="var(--yellow)">●</tspan> New best <tspan dx="8" fill="#f2f2f2">━</tspan> ao12 {last !== null && rounded(last)}</text>
          {label && (() => {
            const ms = values[probe!], left = Math.min(Math.max(LEFT, x(probe!) - width / 2), w - width)
            return <g pointerEvents="none"><line x1={x(probe!)} x2={x(probe!)} y1="30" y2={h - UNDER} stroke="#5a5a5a" />{Number.isFinite(ms) && <circle cx={x(probe!)} cy={y(ms)} r="5" fill="#fff" />}<rect x={left} y="0" width={width} height="26" rx="7" fill="#3a3a3a" /><text x={left + width / 2} y="18" textAnchor="middle" xmlSpace="preserve" style={{ fill: '#fff' }}>{label}</text></g>
          })()}
        </>
      )}
    </svg>
  )
}

function Spread({ values }: { values: number[] }) {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b), low = Math.floor(sorted[0] / 1000), end = Math.floor(sorted[Math.floor(sorted.length * 0.99)] / 1000), step = Math.max(1, Math.ceil((end - low + 1) / 9))
  const bins: { s: number; count: number; last: boolean }[] = []
  for (let s = low; s <= end; s += step) bins.push({ s, count: 0, last: s + step > end })
  for (const ms of values) bins[Math.min(bins.length - 1, Math.floor((ms / 1000 - low) / step))].count++
  const top = Math.max(...bins.map(({ count }) => count))
  return <ul className="bars">{bins.map(({ s, count, last }) => <li key={s}><span>{last && sorted.at(-1)! >= (s + step) * 1000 ? `${s}+` : step > 1 ? `${s}–${s + step}` : s} s</span><i style={{ '--w': `${(count / top) * 100}%` }} /><span>{count}</span></li>)}</ul>
}

function ByCross({ now, on }: { now: Timeline; on: boolean }) {
  const times = new Map<string, number[]>(CROSS.map(({ key }) => [key, []]))
  for (const solve of now.solves) if (solve.cross && Number.isFinite(worth(solve))) times.get(solve.cross)?.push(worth(solve))
  const averages = CROSS.map((one) => { const some = times.get(one.key)!; return { ...one, count: some.length, average: some.length ? mean(some) : 0 } }), top = Math.max(1, ...averages.map(({ average }) => average)), real = on || averages.some(({ count }) => count)
  return (
    <>
      <ul className="bars">{averages.map(({ key, name, paint, count, average }) => <li key={key} className={real ? undefined : 'faint'}><span>{name}</span><i style={{ '--c': paint, '--w': `${real ? (average / top) * 100 : 62 + name.length * 6}%` }} /><span>{real ? (count ? <>{rounded(average)} <small>×{count}</small></> : '–') : ''}</span></li>)}</ul>
      {!on && (
        <div className="offer">
          <Skip colour="var(--green)" />
          <p>{isTouch() ? 'Tap your cross colour after a solve' : <>Stop the timer with <kbd>W</kbd> <kbd>Y</kbd> <kbd>R</kbd> <kbd>O</kbd> <kbd>B</kbd> <kbd>G</kbd> instead of space</>} and this fills in.</p>
          <Press className="soft" onClick={() => { setOption('cross', true); notify(isTouch() ? 'Tap your colour after each solve' : 'Now stop with W Y R O B or G') }}>Turn on</Press>
        </div>
      )}
    </>
  )
}

export function Times() {
  const s = useSkip(), now = line(s), { solves } = now
  if (solves.length < 2) {
    return <section className="sheetpage times" aria-label="Times"><div className="taken"><Skip mood="sleep" /><h2>No times yet</h2><p>Do a few solves and this fills with your graph, your averages and your bests.</p><Press className="primary" onClick={() => go('timer')}>Start solving</Press></div></section>
  }
  const values = solves.map(worth).filter(Number.isFinite), best = now.best(1)
  return (
    <section className="sheetpage times" aria-label="Times">
      <div className="figures">
        <Press onClick={() => best && open({ kind: 'solve', id: solves[best.end].id })}><span>Single</span><b>{best ? clip(best.value) : '–'}</b><small>your best</small></Press>
        {[5, 12, 50, 100].map((size) => <Press key={size} onClick={() => showAverage(size)}><span>ao{size}</span><b>{rounded(now.at(size))}</b><small>best {rounded(now.best(size)?.value)}</small></Press>)}
        <Press onClick={() => open({ kind: 'what' })}><span>Solves</span><b>{solves.length.toLocaleString('en')}</b><small>mean {values.length ? rounded(mean(values)) : '–'}</small></Press>
      </div>
      <div className="graphs">
        <div><header><h2>Getting faster</h2><Seg label="How far back" value={s.span} list={[[50, 'Last 50'], [100, 'Last 100'], [1e9, 'All']]} onPick={(span) => set({ span })} /></header><Chart now={now} span={s.span} /></div>
        <div><header><h2>How your times spread</h2></header><Spread values={values} /></div>
        {!s.training && s.event.startsWith('333') && <div><header><h2>By cross colour</h2></header><ByCross now={now} on={s.options.cross} /></div>}
      </div>
      <History />
    </section>
  )
}
