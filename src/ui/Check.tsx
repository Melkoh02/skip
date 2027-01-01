import { useEffect, useRef, type ReactNode } from 'react'
import { startCheck } from '../actions'
import { algOf, speedBefore, speedOf } from '../cases'
import { caseBy, casesOf } from '../cube/cases'
import { host, isTouch } from '../host'
import { clip } from '../model/averages'
import { set, useSkip } from '../store'
import { checkPress, drill, endCheck, onward, ranked, redo, startedAt } from './speed'
import { CasePicture, I, Moves, Press, Skip } from './pieces'

function Running({ going }: { going: boolean }) {
  const time = useRef<HTMLOutputElement>(null)
  useEffect(() => {
    if (!going) { time.current!.textContent = '0.00'; return }
    let frame = 0
    const run = () => { if (time.current) time.current.textContent = clip(Math.max(0, host().performance.now() - startedAt())); frame = host().requestAnimationFrame(run) }
    run()
    return () => host().cancelAnimationFrame(frame)
  }, [going])
  return <output className="time" ref={time} />
}

export function Check() {
  const s = useSkip(), { check } = s, touch = isTouch()
  if (!check) return null
  const top = (title: string, middle?: ReactNode) => <header><h2>{title}</h2>{middle}<Press className="tool" aria-label="Close" onClick={endCheck}><I n="x" /></Press></header>
  const all = casesOf(check.set), n = check.keys.length
  let body: ReactNode
  if (check.step === 'intro') {
    body = (
      <>
        {top('Speed check')}
        <div className="intro"><div>
          <Skip mood="hop" big />
          <h3>{n} {check.set}{n > 1 && 's'}, five of each in a row</h3>
          <p>Do the algorithm five times without stopping and Skip divides by five. At the end you see which cases cost you the most time in real solves. About {Math.max(1, Math.round((n * 14) / 60))} {Math.round((n * 14) / 60) > 1 ? 'minutes' : 'minute'}.</p>
          <div className="acts">
            <Press className="primary" onClick={(e) => checkPress(e.timeStamp)}>Start {!touch && <kbd>Space</kbd>}</Press>
            {n < all.length && <Press className="soft" onClick={() => startCheck(check.set, all.map(({ key }) => key))}>All {all.length} instead</Press>}
            {check.keys.some((key) => speedOf(key, s)) && <Press className="tool" onClick={() => set({ check: { ...check, step: 'result' } })}>See the last one</Press>}
          </div>
        </div></div>
      </>
    )
  } else if (check.step === 'result') {
    const rank = ranked(check.keys), total = rank.reduce((sum, { cost }) => sum + cost, 0), five = rank.slice(0, 5), part = Math.round((five.reduce((sum, { cost }) => sum + cost, 0) / total) * 100)
    body = (
      <>
        {top('Speed check')}
        <div className="result"><div>
          <div className="lead"><Skip mood="hop" big /><div><h3>{rank.length > 5 ? `These 5 take ${part}% of your ${check.set} time` : 'Done'}</h3><p>Your time on a case, counted by how often it turns up in a solve.</p></div><Press className="primary" onClick={() => drill(five.map(({ key }) => key))}>Drill {five.length > 1 ? `these ${five.length}` : 'it'}</Press></div>
          <ul className="cost">
            <li><span /><span /><b>Cost in real solves</b><span>Time</span><span>Since last</span></li>
            {rank.map(({ key, ms, cost }, i) => {
              const before = speedBefore(key, s), gap = before === null ? 0 : (ms - before) / 1000
              return <li key={key} className={i < 5 ? 'top' : undefined}><CasePicture one={caseBy(key)!} /><b>{caseBy(key)!.short}</b><i style={{ '--w': `${(cost / rank[0].cost) * 100}%` }} /><span>{(ms / 1000).toFixed(2)}</span><span className="quiet">{before === null ? 'new' : `${gap <= 0 ? '−' : '+'}${Math.abs(gap).toFixed(2)}`}</span></li>
            })}
          </ul>
        </div></div>
      </>
    )
  } else {
    const one = caseBy(check.keys[check.at])!, last = check.got.at(-1), going = check.step === 'going', tap = touch ? 'Tap' : 'Space'
    body = (
      <>
        {top(`${check.at + 1} of ${n}`, <div className="progress"><i style={{ width: `${(check.at / n) * 100}%` }} /></div>)}
        <div className="run">
          <div className="what-now"><div className="pic"><CasePicture one={one} /></div><div className="words"><h3>{one.name}</h3><div className="alg"><Moves text={algOf(one, s)} /></div></div></div>
          <Running going={going} />
          <div className="foot">
            {going ? <p>Five times, then stop</p> : <p>{tap} to start, five in a row, {tap.toLowerCase()} to stop</p>}
            {!going && (last ? <div className="redo"><span>{caseBy(last.key)!.name} <b>{(last.ms / 1000).toFixed(2)} s</b></span><Press className="tool" onClick={redo}><I n="again" />Redo</Press><Press className="tool quiet" onClick={onward}>Leave this one out</Press></div> : <Press className="tool quiet" onClick={onward}>I don’t know this one</Press>)}
          </div>
        </div>
      </>
    )
  }
  return <section className="check" aria-label="Speed check" onPointerDown={(e) => { if (!(e.target as HTMLElement).closest('button') && (e.pointerType !== 'mouse' || s.options.mouse) && (check.step === 'wait' || check.step === 'going')) checkPress(e.timeStamp) }}>{body}</section>
}
