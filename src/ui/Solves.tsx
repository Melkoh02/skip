/* The list of solves, beside the timer and on the Times page. */
import { memo, useEffect, useRef, useState } from 'react'
import { mark, remove } from '../actions'
import { caseBy } from '../cube/cases'
import { shown } from '../model/averages'
import { crossBy } from '../model/events'
import type { Solve } from '../model/types'
import { line, open, useSkip } from '../store'
import { CasePicture, I, Press } from './pieces'

const PAGE = 80

const Row = memo(function Row({ solve, n, best, cross }: { solve: Solve; n: number; best: boolean; cross: boolean }) {
  const one = solve.c ? caseBy(solve.c) : undefined, colour = cross ? crossBy(solve.cross) : undefined
  return (
    <li className={best ? 'best' : undefined}>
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

/** Newest first. More of them appear as you scroll. */
export function Solves() {
  useSkip((s) => s.version)
  const cross = useSkip((s) => s.options.cross && !s.training), id = useSkip((s) => s.training?.id ?? s.training?.set ?? s.session)
  const now = line(), { solves } = now, best = now.best(1)?.end
  const [pages, setPages] = useState(1), end = useRef<HTMLLIElement>(null)
  const [shownFor, setShownFor] = useState(id)
  if (shownFor !== id) { setShownFor(id); setPages(1) }
  const first = Math.max(0, solves.length - pages * PAGE)
  useEffect(() => {
    if (!first || !end.current) return
    const watch = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) setPages((n) => n + 1) }, { rootMargin: '400px' })
    watch.observe(end.current)
    return () => watch.disconnect()
  }, [first])
  return (
    <div className="list">
      <ol>
        {solves.slice(first).reverse().map((solve, i) => { const at = solves.length - 1 - i; return <Row key={solve.id} solve={solve} n={at + 1} best={at === best} cross={cross} /> })}
        {first > 0 && <li ref={end} className="end" />}
      </ol>
    </div>
  )
}
