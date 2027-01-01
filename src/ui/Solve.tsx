/* One solve, or an average and the solves in it. */
import { useEffect, useRef, useState } from 'react'
import { mark, remove, setCross, setNote, solveAgain } from '../actions'
import { copy, copyAverage, copySolve } from '../copy'
import { caseBy } from '../cube/cases'
import { Net } from '../cube/Net'
import { cutFor, leftOut, rounded, shown } from '../model/averages'
import { deviation, finite } from '../model/stats'
import { CROSS, eventOf } from '../model/events'
import type { Solve } from '../model/types'
import { book, close, line, open, set, useSkip } from '../store'
import { CasePicture, I, Press, Scramble, Seg } from './pieces'

const when = (at: number) => new Date(at).toLocaleString('en', { weekday: 'long', day: 'numeric', month: 'long', ...(new Date(at).getFullYear() !== new Date().getFullYear() && { year: 'numeric' }), hour: 'numeric', minute: '2-digit' })

/** The time itself, which copies when you press it. */
const Time = ({ text }: { text: string }) => <Press className="bigtime num" aria-label={`${text}, copy`} onClick={() => void copy(text, `${text} copied`)}>{text}<I n="copy" /></Press>

function Note({ solve }: { solve: Solve }) {
  const [text, setText] = useState(solve.note ?? ''), latest = useRef({ solve, text })
  useEffect(() => { latest.current = { solve, text } })
  // Kept when you leave the field, however the sheet is closed.
  const save = () => { const here = book().get(latest.current.solve.id); if (here) setNote(here, latest.current.text) }
  useEffect(() => save, [])
  return <label className="field"><input value={text} maxLength={500} placeholder="Add a comment" aria-label="Comment" autoComplete="off" onChange={(e) => setText(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} /></label>
}

/** Turns to the one before or after, in the list it was opened from. */
export function SolveSteps({ id }: { id: string }) {
  useSkip((s) => s.version)
  const solve = book().get(id), { solves } = line(), at = solves.findIndex((one) => one.id === id)
  if (!solve || at < 0) return null
  const to = (next: number) => set((s) => ({ sheets: [...s.sheets.slice(0, -1), { kind: 'solve', id: solves[next].id }] }))
  return <><Press className="tool" aria-label="The solve before" disabled={!at} onClick={() => to(at - 1)}><I n="prev" /></Press><Press className="tool" aria-label="The solve after" disabled={at === solves.length - 1} onClick={() => to(at + 1)}><I n="next" /></Press></>
}

export function SolveSheet({ id }: { id: string }) {
  useSkip((s) => s.version)
  const cross = useSkip((s) => s.options.cross), solve = book().get(id)
  if (!solve) return <p className="quiet">This one was deleted.</p>
  const training = solve.s.startsWith('train:'), event = training ? '333' : eventOf(solve.s), now = book().line(solve.s), at = now.solves.findIndex((one) => one.id === id), one = solve.c ? caseBy(solve.c) : undefined
  return (
    <div className="solve">
      <div className="top">
        <div><Time text={shown(solve)} /><p className="quiet">{when(solve.at)}</p></div>
        <Seg label="Penalty" value={solve.p} list={[['', 'OK'], ['+2', '+2'], ['dnf', 'DNF']]} onPick={(p) => mark(p, solve)} />
      </div>
      <div className="tiles">
        {[5, 12, 100].map((size) => {
          const value = now.at(size, at), best = value !== null && now.best(size, at)?.end === at
          return <Press key={size} disabled={value === null} data-best={best || undefined} onClick={() => open({ kind: 'average', size, end: at })}><span>ao{size}</span><b>{rounded(value)}</b><small>{best ? 'best yet' : value === null ? 'too early' : 'after this one'}</small></Press>
        })}
      </div>
      {one && <Press className="ofcase" onClick={() => open({ kind: 'case', key: one.key })}><CasePicture one={one} /><span><b>{one.name}</b></span><I n="next" /></Press>}
      {!training && event.startsWith('333') && (cross || solve.cross) && <div className="colours" role="group" aria-label="Cross colour">{CROSS.map(({ key, name, paint }) => <Press key={key} className="cross" style={{ '--c': paint }} aria-pressed={solve.cross === key} aria-label={`${name} cross`} onClick={() => setCross(solve, key)}><i /></Press>)}</div>}
      {solve.scr && <div className="mix"><p><Scramble text={solve.scr} /></p><Net event={event} scramble={solve.scr} /></div>}
      <Note solve={solve} key={id} />
      <div className="acts both">
        {solve.scr && <Press className="soft" onClick={() => solveAgain(solve)}><I n="again" />Solve again</Press>}
        <Press className="soft" onClick={() => void copySolve(solve)}><I n="copy" />Copy</Press>
        <Press className="soft" onClick={() => { close(); remove(solve) }}><I n="bin" />Delete</Press>
      </div>
    </div>
  )
}

export function AverageSheet({ size, end }: { size: number; end: number }) {
  useSkip((s) => s.version)
  const now = line(), part = now.solves.slice(Math.max(0, end - size + 1), end + 1), cut = cutFor(size), out = leftOut(part), value = rounded(now.at(size, end)), steady = Number.isFinite(now.at(size, end)) ? deviation(finite(part.filter((solve) => !out.has(solve)))) : null
  return (
    <>
      <div className="lead-time"><Time text={value} /><Press className="soft" onClick={() => copyAverage(size, end)}><I n="copy" />Copy with scrambles</Press></div>
      <p className="quiet about">{cut ? `The fastest${cut > 1 ? ` ${cut}` : ''} and slowest${cut > 1 ? ` ${cut}` : ''} don’t count, and are in brackets.` : 'The plain mean of three.'}{steady !== null && ` Standard deviation ${rounded(steady)}${cut ? ', of the ones that count' : ''}.`}</p>
      <ol className="avglist">{part.map((solve, i) => <li key={solve.id} className={out.has(solve) ? 'cut' : undefined}><Press onClick={() => open({ kind: 'solve', id: solve.id })}><span>{i + 1}</span><b>{out.has(solve) ? `(${shown(solve)})` : shown(solve)}</b><span>{solve.scr}</span></Press></li>)}</ol>
    </>
  )
}
