import { memo, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { go, trackCross } from '../actions'
import { isTouch } from '../host'
import { clip, mean, rounded, shown, worth, type Timeline } from '../model/averages'
import { CROSS, crossBy } from '../model/events'
import { change, crosses, finite, groups, periods, spread, summary, under, type Unit } from '../model/stats'
import type { Solve } from '../model/types'
import { showAverage } from '../search'
import { line, open, set, useSkip } from '../store'
import { Press, Seg, Skip } from './pieces'
import { History } from './Solves'

const LEFT = 34, UNDER = 22
/** More dots than this can't be told apart, and an ao12 would only be noise. */
const MOST = 700, GROUPS = 130

function Chart({ now, span }: { now: Timeline; span: number }) {
  const svg = useRef<SVGSVGElement>(null), [{ w, h }, setSize] = useState({ w: 0, h: 0 }), [probe, setProbe] = useState<number | null>(null)
  useLayoutEffect(() => {
    const measure = () => { const { clientWidth, clientHeight } = svg.current!; setSize({ w: clientWidth, h: clientHeight }) }, watch = new ResizeObserver(measure)
    measure()
    watch.observe(svg.current!)
    return () => watch.disconnect()
  }, [])
  const { solves } = now, from = Math.max(0, solves.length - span), count = solves.length - from
  const values = solves.slice(from).map(worth), sorted = finite(solves.slice(from)).sort((a, b) => a - b)
  // One forgotten timer shouldn't flatten everything else.
  const usual = sorted[Math.floor(sorted.length * 0.98)] ?? 0, slowest = sorted.at(-1) ?? 0, top = slowest > usual * 2 ? usual * 1.15 : slowest
  const low = Math.floor((sorted[0] ?? 0) / 1000), high = Math.max(low + 1, Math.ceil(top / 1000)), step = Math.max(1, Math.ceil((high - low) / 5))
  const x = (i: number) => LEFT + 6 + (i / Math.max(1, count - 1)) * (w - LEFT - 12), y = (ms: number) => 8 + ((high * 1000 - Math.min(ms, high * 1000)) / ((high - low) * 1000)) * (h - UNDER - 12)
  const every = Math.ceil(count / MOST), lines = []
  for (let s = low; s <= high; s += step) lines.push(s)
  const isBest = (i: number) => now.best(1, from + i)?.end === from + i
  const lots = count > MOST ? groups(values, GROUPS) : null, middle = (lot: { from: number; to: number }) => (lot.from + lot.to) / 2, point = (i: number, ms: number) => `${x(i).toFixed(1)},${y(ms).toFixed(1)}`
  const path = lots ? lots.list.map((lot) => point(middle(lot), lot.middle)).join(' ') : values.map((_, i) => [i, now.at(12, from + i)] as const).filter(([, ms]) => ms !== null && Number.isFinite(ms)).map(([i, ms]) => point(i, ms!)).join(' ')
  const last = now.at(12)
  const find = (e: PointerEvent) => setProbe(Math.max(0, Math.min(count - 1, Math.round(((e.nativeEvent.offsetX - LEFT - 6) / (w - LEFT - 12)) * (count - 1)))))
  const lot = lots && probe !== null ? lots.list.find(({ to }) => to >= probe) ?? lots.list.at(-1) : undefined
  const label = lot ? `${new Date(solves[from + lot.from].at).toLocaleDateString('en', { month: 'short', year: 'numeric' })}   ${rounded(lot.middle)}   half in ${rounded(lot.fast)}–${rounded(lot.slow)}` : probe !== null && solves[from + probe] ? `${shown(solves[from + probe])}${now.at(12, from + probe) === null ? '' : `   ao12 ${rounded(now.at(12, from + probe))}`}` : '', width = label.length * 7 + 16
  return (
    <svg ref={svg} className="chart" viewBox={`0 0 ${w || 1} ${h || 1}`} role="img" aria-label="Your times over time" onPointerMove={find} onPointerLeave={() => setProbe(null)} onClick={() => { if (probe !== null && !lots && !isTouch()) open({ kind: 'solve', id: solves[from + probe].id }) }}>
      {w > 0 && (
        <>
          {lines.map((s) => <g key={s}><line x1={LEFT} x2={w} y1={y(s * 1000)} y2={y(s * 1000)} stroke="#262626" /><text x={LEFT - 8} y={y(s * 1000) + 4} textAnchor="end">{s >= 60 ? clip(s * 1000).slice(0, -3) : s}</text></g>)}
          {lots && <polygon points={[...lots.list.map((lot) => point(middle(lot), lot.slow)), ...[...lots.list].reverse().map((lot) => point(middle(lot), lot.fast))].join(' ')} fill="#f2f2f2" opacity=".17" />}
          {values.map((ms, i) => { const best = isBest(i); return Number.isFinite(ms) && (best || i % every === 0) && <circle key={i} cx={x(i)} cy={y(ms)} r={best ? 4.5 : count > 300 ? 1.7 : 2.4} fill={best ? 'var(--yellow)' : lots ? '#4a4a4a' : '#6f6f6f'} /> })}
          <polyline points={path} stroke="#f2f2f2" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
          <text x={LEFT + 6} y={h - 2}>{(!lots || w > 400) && <><tspan fill="#8f8f8f">●</tspan> Single </>}<tspan dx={!lots || w > 400 ? 8 : 0} fill="var(--yellow)">●</tspan> New best <tspan dx="8" fill="#f2f2f2">━</tspan> {lots ? `Middle of ${many(lots.size)}` : `ao12 ${last === null ? '' : rounded(last)}`}{lots && <><tspan dx="8" fill="#555">■</tspan> Half of them</>}</text>
          {label && (() => {
            const ms = lot ? lot.middle : values[probe!], left = Math.min(Math.max(LEFT, x(probe!) - width / 2), w - width)
            return <g pointerEvents="none"><line x1={x(probe!)} x2={x(probe!)} y1="30" y2={h - UNDER} stroke="#5a5a5a" />{Number.isFinite(ms) && <circle cx={x(probe!)} cy={y(ms)} r="5" fill="#fff" />}<rect x={left} y="0" width={width} height="26" rx="7" fill="#3a3a3a" /><text x={left + width / 2} y="18" textAnchor="middle" xmlSpace="preserve" style={{ fill: '#fff' }}>{label}</text></g>
          })()}
        </>
      )}
    </svg>
  )
}

/** A round time, for the side of a graph. */
const round = (ms: number) => (ms >= 60_000 ? clip(ms).slice(0, -3) : String(+(ms / 1000).toFixed(1)))
const percent = (share: number) => (share === 0 || share === 1 ? `${share * 100}%` : share < 0.001 ? '<0.1%' : share > 0.999 ? '>99.9%' : `${(share * 100).toFixed(share < 0.1 || share > 0.9 ? 1 : 0)}%`)
const many = (count: number) => count.toLocaleString('en')
const signed = (ms: number) => `${ms < 0 ? '−' : '+'}${rounded(Math.abs(ms))}`
const width = (share: number, paint?: string) => ({ '--w': `${share * 100}%`, ...(!share && { minWidth: 0 }), ...(paint && { '--c': paint }) })
/** After the bar. */
const columns = (count: number) => ({ gridTemplateColumns: `max-content minmax(0, 1fr)${' max-content'.repeat(count)}` })
function lasting(ms: number) {
  const minutes = Math.round(ms / 6e4), hours = Math.floor(minutes / 60)
  return hours >= 100 ? `${many(Math.round(minutes / 60))} h` : hours ? `${hours} h ${minutes % 60} min` : minutes ? `${minutes} min` : `${Math.round(ms / 1000)} s`
}

function Numbers({ solves }: { solves: Solve[] }) {
  const sum = summary(solves)
  if (!sum) return <p className="quiet">Only DNFs here.</p>
  const rows: [string, string, string][] = [
    ['Mean', rounded(sum.mean), 'All of them, divided by how many'],
    ['Standard deviation', rounded(sum.deviation), sum.deviation === null ? 'Needs two times' : `How far a solve usually is from your mean: ${Math.round((sum.deviation / sum.mean) * 100)}% of it. Lower is steadier`],
    ['Median', rounded(sum.median), 'Half are faster, half are slower'],
    ['Middle half', `${rounded(sum.fast)} – ${rounded(sum.slow)}`, 'A quarter is faster than this, a quarter slower'],
    ['+2 and DNF', `${percent(sum.plus2)}, ${percent(sum.dnf)}`, 'DNFs are left out of the numbers above'],
    ['Time spent', lasting(sum.spent), 'With the timer running'],
  ]
  return <dl className="numbers">{rows.map(([name, value, about]) => <div key={name}><dt>{name}<small>{about}</small></dt><dd>{value}</dd></div>)}</dl>
}

function Spread({ values }: { values: number[] }) {
  const bins = spread(values), top = Math.max(...bins.map(({ count }) => count))
  return <ul className="bars" style={columns(2)}>{bins.map(({ from, to, count, open: end }) => <li key={from}><span>{end === 'below' ? `Under ${round(to)}` : end === 'above' ? `${round(from)}+` : `${round(from)}–${round(to)}`}</span><i style={width(count / top)} /><span>{many(count)}</span><span>{percent(count / values.length)}</span></li>)}</ul>
}
const Under = ({ solves }: { solves: Solve[] }) => <ul className="bars" style={columns(1)}>{under(solves).map(({ ms, share }) => <li key={ms}><span>Under {round(ms)}</span><i className="of" style={width(share)} /><span>{percent(share)}</span></li>)}</ul>

function ByCross({ solves, on }: { solves: Solve[]; on: boolean }) {
  const { most, count: all, rows } = crosses(solves, CROSS.map(({ key }) => key)), main = crossBy(most)!.name, compared = rows.some(({ by }) => by !== null)
  return (
    <>
      <ul className="bars" style={columns(!all ? 0 : compared ? 3 : 2)}>
        {all > 0 && <li className="head"><span /><span /><span>Solves</span><span>Mean</span>{compared && <span>vs {main}</span>}</li>}
        {rows.map(({ key, count, share, mean: average, by, sure }) => {
          const { name, paint } = crossBy(key)!
          return <li key={key} className={all ? undefined : 'faint'}><span>{name}</span><i style={width(all ? share : 0.6 + name.length * 0.05, paint)} />{all > 0 && <><span>{many(count)}</span><span>{rounded(average)}</span>{compared && <span className={sure ? 'sure' : undefined}>{by === null ? '–' : signed(by)}</span>}</>}</li>
        })}
      </ul>
      {all > 0 && <p className="quiet note">The bars are how often you use each one.{compared && ` “vs ${main}” compares each solve with the ${main.toLowerCase()} ones around it, so getting faster over time doesn’t count. In grey, it can still be chance.`}</p>}
      {!on && (
        <div className="offer">
          <Skip colour="var(--green)" />
          <p>{isTouch() ? 'Tap your cross colour after a solve' : <>Stop the timer with <kbd>W</kbd> <kbd>Y</kbd> <kbd>R</kbd> <kbd>O</kbd> <kbd>B</kbd> <kbd>G</kbd> instead of space</>} and {all ? 'new solves count here too' : 'this fills in'}.</p>
          <Press className="soft" onClick={() => { trackCross(isTouch()) }}>Turn on</Press>
        </div>
      )}
    </>
  )
}

const dated = (from: number, unit: Unit) => {
  const say = (at: number, how: Intl.DateTimeFormatOptions) => new Date(at).toLocaleDateString('en', how)
  return unit === 'year' ? say(from, { year: 'numeric' }) : unit === 'month' ? say(from, { month: 'short', year: 'numeric' }) : unit === 'week' ? say(from, { month: 'short', day: 'numeric' }) : say(from, { weekday: 'short', day: 'numeric' })
}
function Practice({ solves }: { solves: Solve[] }) {
  const { rows, unit } = periods(solves), top = Math.max(...rows.map(({ count }) => count))
  return <ul className="bars" style={columns(2)}><li className="head"><span>{unit === 'week' ? 'Week of' : ''}</span><span /><span>Solves</span><span>Mean</span></li>{rows.map(({ from, count, mean: average }) => <li key={from}><span>{dated(from, unit)}</span><i style={width(count / top)} /><span>{many(count)}</span><span>{rounded(average)}</span></li>)}</ul>
}

/** How this stretch compares with the one before it, or all of them from first to last. */
function Progress({ solves, span }: { solves: Solve[]; span: number }) {
  const all = solves.length <= span, size = all ? 100 : span, last = solves.slice(-size), before = all ? solves.slice(0, size) : solves.slice(-2 * size, -size)
  const found = solves.length >= 2 * size ? change(before, last) : null
  if (!found) return null
  const than = all ? 'your first 100' : `the ${many(size)} before`, who = all ? 'Your last 100 are' : 'These are'
  return <p className="quiet">{found.sure ? <>{who} <b>{rounded(Math.abs(found.by))} {found.by < 0 ? 'faster' : 'slower'}</b> than {than}.</> : `${who} about as fast as ${than}.`}</p>
}

/** All of it is about the same stretch of solves. */
const Stats = memo(function Stats({ now, span, cross, on }: { now: Timeline; /** So that it's worked out again only when a solve changed. */ version: number; span: number; cross: boolean; on: boolean }) {
  const { solves } = now, part = solves.slice(-Math.min(span, solves.length)), values = finite(part), which = solves.length <= span ? `All ${many(solves.length)}` : `Last ${many(span)}`
  const spans: [number, string][] = [[50, '50'], [100, '100'], [1000, '1,000']]
  return (
    <div className="graphs">
      <div><header><h2>Your times</h2><Seg label="How far back" value={span} list={[...spans.map(([size, name]): [number, string] => [size, `Last ${name}`]), [1e9, 'All']]} onPick={(next) => set({ span: next })} /></header><Progress solves={solves} span={span} /><Chart now={now} span={span} /></div>
      <div><header><h2>In numbers</h2><small>{which}</small></header><Numbers solves={part} /></div>
      <div><header><h2>How your times spread</h2><small>{which}</small></header><Spread values={values} /></div>
      <div><header><h2>How often you’re under</h2><small>{which}</small></header><Under solves={part} /></div>
      {cross && <div><header><h2>Cross colours</h2><small>{which}</small></header><ByCross solves={part} on={on} /></div>}
      <div><header><h2>How much you solve</h2><small>{which}</small></header><Practice solves={part} /></div>
    </div>
  )
})

export function Times() {
  const s = useSkip(), now = line(s), { solves } = now
  if (solves.length < 2) {
    return <section className="sheetpage times" aria-label="Times"><div className="taken"><Skip mood="sleep" /><h2>No times yet</h2><p>Do a few solves and this fills with your graph, your averages and your bests.</p><Press className="primary" onClick={() => go('timer')}>Start solving</Press></div></section>
  }
  const values = finite(solves), best = now.best(1)
  return (
    <section className="sheetpage times" aria-label="Times">
      <div className="figures">
        <Press onClick={() => best && open({ kind: 'solve', id: solves[best.end].id })}><span>Single</span><b>{best ? clip(best.value) : '–'}</b><small>your best</small></Press>
        {[5, 12, 50, 100].map((size) => <Press key={size} onClick={() => showAverage(size)}><span>ao{size}</span><b>{rounded(now.at(size))}</b><small>best {rounded(now.best(size)?.value)}</small></Press>)}
        <Press onClick={() => open({ kind: 'what' })}><span>Solves</span><b>{solves.length.toLocaleString('en')}</b><small>mean {values.length ? rounded(mean(values)) : '–'}</small></Press>
      </div>
      <Stats now={now} version={s.version} span={s.span} cross={!s.training && s.event.startsWith('333')} on={s.options.cross} />
      <History />
    </section>
  )
}
