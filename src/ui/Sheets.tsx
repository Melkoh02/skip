import { useState, type ReactNode } from 'react'
import { addSession, addToTraining, moveSession, pickedFor, removeSession, removeSet, renameSession, renameSet, setCases, setEvent, setMine, setOption, setSession, setState, train, trainOne } from '../actions'
import { algOf, caseTimes, infoOf, speedOf, STATES } from '../cases'
import { caseBy, casesOf } from '../cube/cases'
import { moves, solvesCase } from '../cube/cube'
import { Net } from '../cube/Net'
import { canStayOnTop, host, isTouch, shapeOf, stayOnTop } from '../host'
import { install, useInstall } from '../install'
import { CROSS, crossBy, EVENTS, eventBy, eventOf } from '../model/events'
import { eventNameOf, into, type Incoming } from '../model/files'
import { ALL_PARTS, fits, flipBare, flipPart, PARTS } from '../parts'
import { back, close, eventNow, fresh, get, line, nameOf, open, pickOf, sessionsOf, set, useSkip, type Sheet } from '../store'
import { useAccount } from '../sync/account'
import { canSignIn } from '../sync/config'
import { newest, saysSync } from '../sync/says'
import { bringIn, pickFile, saveCopy, saveForCsTimer } from '../transfer'
import { AccountSheet } from './Account'
import { Dialog } from './Dialog'
import { CasePicture, I, Moves, Press, Seg, Skip, Switch } from './pieces'
import { AverageSheet, SolveSheet, SolveSteps } from './Solve'

const number = (n: number) => n.toLocaleString('en')
const solveTitle = (id: string) => { const at = line().solves.findIndex((one) => one.id === id); return at < 0 ? 'Solve' : `Solve ${number(at + 1)}` }

/* ---- What to solve ---- */
function What() {
  const s = useSkip(), sets = [...s.sets].sort((a, b) => a.order - b.order).map(pickOf)
  return (
    <>
      <section><div className="events">{EVENTS.map(({ id, name }) => <Press key={id} aria-pressed={!s.training && id === s.event} onClick={() => setEvent(id)}>{name}</Press>)}</div></section>
      <section>
        <h3>{eventBy(s.event).name} sessions</h3>
        <div className="chips">
          {sessionsOf(s.event, s).map(({ id, name, count }) => <Press key={id} aria-pressed={!s.training && id === s.session} onClick={() => setSession(id)}>{name}<span>{number(count)}</span></Press>)}
          <Press aria-label="New session" onClick={() => open({ kind: 'name', title: 'Name this session', value: '', done: (name) => addSession(s.event, name) })}><I n="plus" /></Press>
          <Press aria-label={`Rename or delete ${nameOf(s.session)}`} onClick={() => open({ kind: 'session', id: s.session })}><I n="more" /></Press>
        </div>
      </section>
      <section>
        <h3>Training sets: scrambles that end in the cases you picked</h3>
        <div className="rows">
          {sets.map((one) => <Press key={one.id} aria-pressed={s.training?.id === one.id} onClick={() => train(one)}><span><b>{one.name}</b><small>{one.ids.length} of {casesOf(one.set).length} {one.set}s</small></span><span className="pile">{one.ids.slice(0, 5).map((id) => <CasePicture key={id} one={caseBy(`${one.set} ${id}`)!} tiny />)}</span></Press>)}
          <Press onClick={() => set({ page: 'algs', sheets: [], result: null })}><I n="plus" /><span>{sets.length ? 'Pick other cases' : 'Pick the cases to train'}</span></Press>
        </div>
      </section>
    </>
  )
}

function Name({ sheet }: { sheet: Extract<Sheet, { kind: 'name' }> }) {
  const [text, setText] = useState(sheet.value)
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) sheet.done(text.trim()) }}>
      <label className="field"><input autoFocus value={text} maxLength={40} autoComplete="off" aria-label="Name" onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} /></label>
      <div className="acts"><button className="primary">Save</button></div>
    </form>
  )
}
/** Picks a session. */
const Into = ({ label, value, onPick, children }: { label: string; value: string; onPick: (id: string) => void; children: ReactNode }) => <label className="into"><select aria-label={label} value={value} onChange={(e) => onPick(e.target.value)}>{children}</select><I n="down" /></label>
/** Another name, or gone. */
function Rename({ name, rename, remove, button }: { name: string; rename: (name: string) => void; remove: () => void; button: string }) {
  const [text, setText] = useState(name)
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (text.trim() && text.trim() !== name) rename(text.trim()); back() }}>
      <label className="field"><input value={text} maxLength={40} autoComplete="off" aria-label="Name" onChange={(e) => setText(e.target.value)} /></label>
      <div className="acts"><button className="primary">Save</button><span className="push" /><Press className="tool" onClick={remove}><I n="bin" />{button}</Press></div>
    </form>
  )
}

/** All of its solves, to another session of this event. */
function Move({ id, count }: { id: string; count: number }) {
  const s = useSkip(), others = sessionsOf(eventOf(id), s).filter((one) => one.id !== id), [to, setTo] = useState(others[0]?.id ?? '')
  if (!count || !others.length) return null
  return (
    <section className="moving">
      <h3>Move {count === 1 ? 'its solve' : `all ${number(count)} solves`} to another session</h3>
      <div className="move">
        <Into label="Move to" value={to} onPick={setTo}>{others.map((one) => <option key={one.id} value={one.id}>{one.name}{one.count > 0 && ` (${number(one.count)})`}</option>)}</Into>
        <Press className="soft" onClick={() => moveSession(id, to)}>Move</Press>
      </div>
    </section>
  )
}

/* ---- A case ---- */
function CaseSheet({ id, typed }: { id: string; typed?: string }) {
  const s = useSkip(), one = caseBy(id)!, { state, mine } = infoOf(id, s), speed = speedOf(id, s), alg = algOf(one, s), count = moves(alg).length
  const [text, setText] = useState(typed ?? mine ?? ''), good = !!text.trim() && solvesCase(one, text)
  const pick = pickedFor(one.set), inside = pick.ids.includes(one.id)
  const change = (next: string) => { setText(next); const clean = next.trim(); if (!clean && mine) setMine(id, ''); else if (clean && clean !== mine && solvesCase(one, clean)) setMine(id, clean) }
  return (
    <>
      <div className="casebig">
        <CasePicture one={one} />
        <div>
          <div className="alg"><Moves text={alg} /></div>
          <div className="facts">
            <div><b>{speed ? `${(speed / 1000).toFixed(2)} s` : '–'}</b><span className="quiet">Speed check</span></div>
            <div><b>{speed ? ((count / speed) * 1000).toFixed(1) : count}</b><span className="quiet">{speed ? 'turns a second' : 'moves'}</span></div>
            {one.odds > 0 && <div><b>1 in {Math.round(1 / one.odds)}</b><span className="quiet">solves</span></div>}
            <div><b>{caseTimes(id).length}</b><span className="quiet">drilled</span></div>
          </div>
        </div>
      </div>
      <div className="acts"><Seg label="How well you know it" value={state} list={STATES.map((name, i) => [i as 0 | 1 | 2, name])} onPick={(next) => setState(id, next)} /></div>
      <div className="acts"><Press className="primary" onClick={() => trainOne(id)}>Drill this one</Press><Press className="soft" onClick={() => setCases(pick, [one.id], !inside)}><I n={inside ? 'x' : 'plus'} />{inside ? 'Take out of' : 'Add to'} {pick.name}</Press></div>
      <section>
        <h3>Your own algorithm</h3>
        <label className="field"><input placeholder="Type or paste it here" autoComplete="off" autoCapitalize="off" spellCheck={false} aria-label="Your own algorithm" value={text} onChange={(e) => change(e.target.value)} />{text.trim() && <em className={good ? 'yes' : 'no'}>{good ? `Solves it, ${moves(text).length} moves` : 'Doesn’t solve it yet'}</em>}</label>
        {typed && good && typed !== mine && <div className="acts"><Press className="soft" onClick={() => setMine(id, text.trim())}>Use this one from now on</Press></div>}
      </section>
    </>
  )
}
function Add() {
  const s = useSkip(), pick = fresh(s.training, s)
  if (!pick) return null
  return (
    <>
      <p className="quiet about">Tap the one you just learned. It joins your next scrambles.</p>
      <div className="pickgrid">{casesOf(pick.set).filter(({ id }) => !pick.ids.includes(id)).map((one) => { const { state } = infoOf(one.key, s); return <Press key={one.key} className="mini" onClick={() => addToTraining(one.id)}><CasePicture one={one} />{one.short}<small>{state ? STATES[state] : '\u00a0'}</small></Press> })}</div>
    </>
  )
}

/* ---- Settings ---- */
const Setting = ({ name, more, children }: { name: string; more?: ReactNode; children: ReactNode }) => <div className="setrow"><span>{name}{more && <small>{more}</small>}</span>{children}</div>
const Dots = () => <span className="dots">{CROSS.map(({ key, paint }) => <i key={key} style={{ '--c': paint }} />)}</span>
function UsualCross() {
  const usual = useSkip((s) => s.options.crossUsual), name = crossBy(usual)?.name
  return (
    <Setting name="Usual cross" more={name ? `New solves are ${name.toLowerCase()} unless you say otherwise. Press it again for none.` : 'New solves have no colour until you pick one'}>
      <div className="colours" role="group" aria-label="Usual cross">{CROSS.map(({ key, name, paint }) => <Press key={key} className="cross" style={{ '--c': paint }} aria-label={name} title={name} aria-pressed={key === usual} onClick={() => setOption('crossUsual', key === usual ? '' : key)}><i /></Press>)}</div>
    </Setting>
  )
}
function Settings() {
  const o = useSkip((s) => s.options), hands = useSkip((s) => s.hands), hide = useSkip((s) => s.hide), training = useSkip((s) => !!s.training), touch = isTouch(), shape = shapeOf(host().innerWidth, host().innerHeight, touch)
  return (
    <>
      <Setting name="Inspection" more="15 seconds, with calls at 8 and 12"><Seg label="Inspection" value={o.inspect} list={[['off', 'Off'], ['on', 'On'], ['voice', 'With voice']]} onPick={(value) => setOption('inspect', value)} /></Setting>
      <Setting name="Cross colour" more={<>{touch ? 'Tap the colour after a solve to change it' : 'Stop with W Y R O B G, or click the colour after a solve'}<Dots /></>}><Switch label="Cross colour" on={o.cross} onFlip={() => setOption('cross', !o.cross)} /></Setting>
      {o.cross && <UsualCross />}
      <Setting name="Start with" more="Both hands works like a stackmat, for a phone or tablet on a table. Only on this device."><Seg label="Start with" value={hands} list={[['one', 'One touch'], ['two', 'Both hands']]} onPick={(value) => set({ hands: value })} /></Setting>
      <Setting name="Start with the mouse" more="Hold the button on the timer, like a finger"><Switch label="Start with the mouse" on={o.mouse} onFlip={() => setOption('mouse', !o.mouse)} /></Setting>
      <Setting name="Hold for"><Seg label="Hold for" value={o.hold} list={[[0, 'No wait'], [300, '0.3 s'], [550, '0.55 s']]} onPick={(value) => setOption('hold', value)} /></Setting>
      <Setting name="While solving, show"><Seg label="While solving, show" value={o.live} list={[['hundredths', '12.34'], ['seconds', '12'], ['hidden', 'Nothing']]} onPick={(value) => setOption('live', value)} /></Setting>
      <div className="setrow parts">
        <span>On the timer page<small>Only on this device.{!touch && <> Press <kbd>\</kbd> to hide everything but the scramble and the time.</>}</small></span>
        <div role="group" aria-label="On the timer page">{ALL_PARTS.filter((part) => fits(part, shape, training)).map((part) => <Press key={part} aria-pressed={!hide.includes(part)} onClick={() => flipPart(part)}><i><I n="tick" /></i>{PARTS[part]}</Press>)}</div>
        {touch && <Press className="soft" onClick={flipBare}><I n="eye" />Only the scramble and time</Press>}
      </div>
      {canStayOnTop && <Setting name="Keep on top" more="A small timer window that stays over your video"><Press className="soft" onClick={() => void stayOnTop()}><I n="pin" />Open</Press></Setting>}
      <Setting name="Bring in solves" more="From csTimer or SolveArena, or a copy you saved here"><Press className="soft" onClick={pickFile}><I n="file" />Choose a file</Press></Setting>
      <Setting name="Save a copy" more="Everything in one file, or your solves in a file csTimer can open"><Press className="soft" onClick={saveCopy}><I n="save" />Everything</Press><Press className="soft" onClick={saveForCsTimer}>For csTimer</Press></Setting>
    </>
  )
}

const KEYS: [string, string[]][] = [
  ['Hold, start, stop', ['Space']], ['Cancel, nothing saved', ['Esc']], ['Search and commands', ['/']], ['OK, +2, DNF', ['1', '2', '3']], ['Delete the last solve', ['⌫']], ['Undo', ['Ctrl', 'Z']],
  ['Other scrambles', ['←', '→']], ['What to solve', ['E']], ['Copy the scramble, or the time or average that is open', ['Ctrl', 'C']], ['Only the scramble and the time', ['\\']], ['Settings', ['S']], ['Times', ['T']], ['Algorithms', ['A']], ['Show the case, in training', ['H']], ['These shortcuts', ['?']],
]
function Keys() {
  const on = useSkip((s) => s.options.cross)
  return (
    <>
      <ul className="keylist">{KEYS.map(([name, keys]) => <li key={name}><span>{name}</span>{keys.map((key) => <kbd key={key}>{key}</kbd>)}</li>)}</ul>
      <Setting name="Cross colour" more={<>Stop with the first letter of your cross instead of space<Dots /></>}><Switch label="Cross colour" on={on} onFlip={() => setOption('cross', !on)} /></Setting>
      {on && <UsualCross />}
    </>
  )
}

/* ---- You ---- */
const ON_IPHONE = /iPhone|iPad/.test(navigator.userAgent) && !matchMedia('(display-mode: standalone)').matches
function You() {
  const account = useAccount(), { state, sync, email } = account, prompt = useInstall((s) => s.prompt)
  useSkip((s) => s.version)
  const last = state === 'in' ? newest() : null
  const mood = state !== 'in' ? 'idle' : sync === 'waiting' ? 'sleep' : sync === 'synced' ? 'hop' : sync === 'syncing' ? 'idle' : 'worry'
  const [words, more] = state === 'in' ? [saysSync(account), email]
    : canSignIn ? ['Sign in to have your solves on your phone, tablet and computer. Without an account they stay on this device.', ''] : ['Your solves are kept on this device.', 'Save a copy now and then, or to move to another device.']
  return (
    <>
      <div className="devices"><Skip mood={mood} /><div><p>{words}</p>{more && <p className="quiet">{more}</p>}</div></div>
      {canSignIn && <div className="acts"><Press className={state === 'in' ? 'soft' : 'primary'} onClick={() => open({ kind: 'account' })}>{state === 'in' ? 'Your account' : state === 'none' || state === 'loading' ? 'Sign in' : 'Go on signing in'}</Press></div>}
      <section className="rows">
        {last && <Press onClick={() => { setSession(last.solve.s); close() }}><I n="timer" /><span>{last.total} on this device<small>{last.text}</small></span></Press>}
        <Press onClick={() => open({ kind: 'settings' })}><I n="gear" /><span>Settings</span><kbd className="keys-only">S</kbd></Press>
        <Press className="keys-only" onClick={() => open({ kind: 'keys' })}><I n="keys" /><span>Shortcuts</span><kbd>?</kbd></Press>
        <Press onClick={pickFile}><I n="file" /><span>Bring in your solves</span></Press>
        {prompt && <Press onClick={() => void install()}><I n="save" /><span>Install Skip<small>Opens like an app, also without internet</small></span></Press>}
        {ON_IPHONE && !prompt && <li><I n="save" /><span>Install Skip<small>Press Share in Safari, then Add to Home Screen</small></span></li>}
      </section>
    </>
  )
}

/* ---- What a file holds, before any of it is added ---- */
function Import({ found }: { found: Incoming }) {
  const [off, setOff] = useState<string[]>([]), [places, setPlaces] = useState<Record<string, string>>({})
  const groups = found.groups.filter(({ solves }) => solves.length), here = found.groups.reduce((sum, group) => sum + group.here, 0), chosen = groups.filter(({ session }) => !off.includes(session)), count = chosen.reduce((sum, { solves }) => sum + solves.length, 0)
  const extra = found.items.length
  return (
    <>
      <p className="quiet about">
        {groups.length ? `${number(groups.reduce((sum, { solves }) => sum + solves.length, 0))} new solves. ` : 'No new solves. '}
        {here > 0 && `${number(here)} are here already and are left out. `}
        {extra > 0 && `Also ${number(extra)} ${extra === 1 ? 'session, set or case' : 'sessions, sets and cases'}. `}
        Nothing you have is replaced.
      </p>
      {groups.length > 0 && (
        <div className="rows pickrows">
          {groups.map(({ session, name, isNew, solves }) => {
            const on = !off.includes(session), from = new Date(solves[0].at).getFullYear(), to = new Date(solves.at(-1)!.at).getFullYear()
            const check = <Press key={session} role="checkbox" aria-checked={on} onClick={() => setOff(on ? [...off, session] : off.filter((id) => id !== session))}><i className="box"><I n="tick" /></i><span><b>{name}</b><small>{eventNameOf(session)}{from > 2010 && `, ${from === to ? from : `${Math.min(from, to)} to ${Math.max(from, to)}`}`}</small></span><span className="num">{number(solves.length)}</span></Press>
            // A copy of Skip's own goes back to where it came from.
            if (found.from === 'Skip') return check
            return (
              <div className="goes" key={session}>
                {check}
                {on && (
                  <div className="where">
                    <span>Add to</span>
                    <Into label={`Add ${eventNameOf(session)} ${name} to`} value={places[session] ?? session} onPick={(id) => setPlaces({ ...places, [session]: id })}>
                      {isNew && <option value={session}>New session, {name}</option>}
                      {sessionsOf(eventOf(session)).map((one) => <option key={one.id} value={one.id}>{one.name}{one.count > 0 && ` (${number(one.count)})`}</option>)}
                    </Into>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
      <div className="acts"><Press className="primary" disabled={!count && !extra} onClick={() => bringIn(found, chosen.map((group) => into(group, places[group.session] ?? group.session)))}>{count ? `Add ${number(count)} ${count === 1 ? 'solve' : 'solves'}` : extra ? 'Add them' : 'Nothing to add'}</Press><Press className="tool" onClick={close}>Cancel</Press></div>
    </>
  )
}

/** As large as the window allows. A tap anywhere closes it. */
function Large() {
  const { scramble } = useSkip(), event = useSkip(eventNow)
  return <Dialog name="large" label="The scramble" close={close}><Press aria-label="Close" onClick={close}><Net event={event} scramble={scramble?.scr ?? ''} /></Press></Dialog>
}

function content(sheet: Exclude<Sheet, { kind: 'net' }>): { title: string; body: ReactNode; wide?: boolean; tools?: ReactNode } {
  const s = get()
  switch (sheet.kind) {
    case 'what': return { title: 'What are you solving?', body: <What />, wide: true }
    case 'solve': return { title: solveTitle(sheet.id), body: <SolveSheet id={sheet.id} key={sheet.id} />, tools: <SolveSteps id={sheet.id} /> }
    case 'average': return { title: sheet.size === 3 ? 'mo3' : `ao${sheet.size}`, body: <AverageSheet size={sheet.size} end={sheet.end} /> }
    case 'case': { const one = caseBy(sheet.key)!; return { title: one.name, body: <CaseSheet id={sheet.key} typed={sheet.typed} key={sheet.key} /> } }
    case 'add': return { title: `Add to ${fresh(s.training)?.name ?? 'the set'}`, body: <Add /> }
    case 'settings': return { title: 'Settings', body: <Settings /> }
    case 'keys': return { title: 'Shortcuts', body: <Keys /> }
    case 'you': return { title: s.ready && canSignIn && useAccount.getState().state === 'in' ? 'Your account' : canSignIn ? 'Every device, one history' : 'You', body: <You /> }
    case 'account': return { title: 'Account', body: <AccountSheet /> }
    case 'import': return { title: `From ${sheet.found.from}`, body: <Import found={sheet.found} /> }
    case 'name': return { title: sheet.title, body: <Name sheet={sheet} /> }
    case 'session': {
      const count = sessionsOf(eventOf(sheet.id)).find(({ id }) => id === sheet.id)?.count ?? 0, kept = s.sessions.some(({ id }) => id === sheet.id)
      return { title: nameOf(sheet.id), body: <><Rename name={nameOf(sheet.id)} rename={(name) => renameSession(sheet.id, name)} remove={() => { if (kept || count) removeSession(sheet.id); else back() }} button={count ? `Delete with its ${number(count)} ${count === 1 ? 'solve' : 'solves'}` : 'Delete'} /><Move id={sheet.id} count={count} /></> }
    }
    case 'set': { const name = s.sets.find(({ id }) => id === sheet.id)?.name ?? ''; return { title: name, body: <Rename name={name} rename={(next) => renameSet(sheet.id, next)} remove={() => removeSet(sheet.id)} button="Delete this set" /> } }
  }
}
export function Sheets() {
  const sheets = useSkip((s) => s.sheets)
  useSkip((s) => s.version)
  const sheet = sheets.at(-1), deep = sheets.length, [was, setWas] = useState({ deep, way: '' })
  if (deep !== was.deep) setWas({ deep, way: !deep || !was.deep ? '' : deep > was.deep ? 'on' : 'back' })
  if (!sheet) return null
  if (sheet.kind === 'net') return <Large />
  const { title, body, wide, tools } = content(sheet)
  return (
    <Dialog name={wide ? 'sheet wider' : 'sheet'} label={title} close={close}>
      <header>{sheets.length > 1 && <Press className="tool" aria-label="Back" onClick={back}><I n="prev" /></Press>}<h2>{title}</h2>{tools}<Press className="tool" aria-label="Close" onClick={close}><I n="x" /></Press></header>
      <div className="in" data-way={was.way || undefined} key={`${sheets.length} ${sheet.kind}`}>{body}</div>
    </Dialog>
  )
}
