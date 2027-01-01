import { addSet, pickedFor, setCases, startCheck, train } from '../actions'
import { infoOf, speedOf, STATES } from '../cases'
import { casesOf, SETS } from '../cube/cases'
import type { Case } from '../model/types'
import { back, open, pickOf, set, useSkip, type Pick } from '../store'
import { CasePicture, I, Press, Seg } from './pieces'

export function Algs() {
  const s = useSkip(), all = casesOf(s.set), picked = pickedFor(s.set), groups = [...new Set(all.map(({ group }) => group))], known = all.filter(({ key }) => infoOf(key, s).state === 2).length, n = picked.ids.length
  const kept = s.sets.filter((one) => one.set === s.set).sort((a, b) => a.order - b.order).map(pickOf)
  const pick = (name: string, cases: Case[]): Pick => ({ set: s.set, name, ids: cases.map(({ id }) => id) })
  const ready = [
    pick('Everything', all), pick('Learning', all.filter(({ key }) => infoOf(key, s).state === 1)), pick('Known', all.filter(({ key }) => infoOf(key, s).state === 2)),
    pick('My slowest', all.filter(({ key }) => speedOf(key, s)).sort((a, b) => speedOf(b.key, s)! - speedOf(a.key, s)!).slice(0, 5)),
  ].filter(({ ids }) => ids.length)
  const isPicked = (one: Pick) => one.id === picked.id && one.name === picked.name
  return (
    <>
      <section className="sheetpage algs" aria-label="Algorithms">
        <div className="head">
          <Seg label="Which algorithms" value={s.set} list={SETS.map((one) => [one, one])} onPick={(one) => set({ set: one })} />
          <span className="count">{known} of {all.length} <span>known</span></span>
          <span className="push" />
          <Press className="soft" onClick={() => startCheck(s.set)}><I n="bolt" />Speed check</Press>
        </div>
        <div className="trainsets">
          <span>Training sets</span>
          <div className="chips scroll">
            {kept.map((one) => <Press key={one.id} aria-pressed={isPicked(one)} onClick={() => set({ picked: one })}>{one.name}<span>{one.ids.length}</span></Press>)}
            {ready.map((one) => <Press key={one.name} aria-pressed={isPicked(one)} onClick={() => set({ picked: one })}>{one.name}<span>{one.ids.length}</span></Press>)}
            <Press aria-label="New training set" onClick={() => open({ kind: 'name', title: 'Name this set', value: `My ${s.set}s`, done: (name) => { addSet(s.set, name); back() } })}><I n="plus" /></Press>
          </div>
        </div>
        <div className="groups">
          {groups.map((group) => {
            const list = all.filter((one) => one.group === group), every = list.every(({ id }) => picked.ids.includes(id))
            return (
              <div className="group" key={group}>
                <header><h2>{group}</h2><Press className="tool" onClick={() => setCases(picked, list.map(({ id }) => id).filter((id) => picked.ids.includes(id) === every), !every)}>{every ? 'Untick' : 'Tick'} {list.length > 1 && `all ${list.length}`}</Press></header>
                <div className="cases">
                  {list.map((one) => {
                    const inside = picked.ids.includes(one.id), { state } = infoOf(one.key, s), speed = speedOf(one.key, s)
                    return (
                      <div className="case" data-in={inside} key={one.key}>
                        <Press aria-label={`${one.name}, ${STATES[state]}`} onClick={() => open({ kind: 'case', key: one.key })}><CasePicture one={one} /><b>{one.short}</b><small>{speed ? `${(speed / 1000).toFixed(2)} s` : state ? STATES[state] : '\u00a0'}</small></Press>
                        <span className="state" data-s={state} title={STATES[state]}><i /><i /></span>
                        <Press className="tick" role="checkbox" aria-checked={inside} aria-label={`Train the ${one.name}`} onClick={() => setCases(picked, [one.id], !inside)}><i><I n="tick" /></i></Press>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      </section>
      <div className="tray">
        <span className="count">{n ? `${n} ${n === 1 ? 'case' : 'cases'}` : 'Nothing ticked'}<small>{n || picked.id ? picked.name : 'Tick the ones you want'}</small></span>
        {picked.id && <Press className="tool" aria-label={`Rename or delete ${picked.name}`} onClick={() => open({ kind: 'set', id: picked.id! })}><I n="more" /></Press>}
        <Press className="primary" disabled={!n} onClick={() => train(picked)}>Train {n === 1 ? 'it' : n ? 'these' : ''}</Press>
      </div>
    </>
  )
}
