/* Everything that changes something. What is kept can be undone. */
import { caseBy, casesOf } from './cube/cases'
import { infoOf } from './cases'
import { keep, now } from './keep'
import { shown, worth } from './model/averages'
import { crossBy, eventOf, FIRST_NAME } from './model/events'
import { newId, type Change, type Penalty, type SetName, type Solve, type TrainingSet } from './model/types'
import { insert, step } from './scramble/queue'
import { back, book, close, fresh, get, line, lineId, nameOf, notify, pickOf, set, type Options, type Page, type Pick } from './store'

/* ---- Undo ---- */
const past: (() => void)[] = []
const remember = (undoing: () => void) => { past.push(undoing); if (past.length > 200) past.shift() }
export function undo() {
  const last = past.pop()
  if (!last) return notify('Nothing to undo')
  last()
  notify('Undone')
}
/** Another person's changes, or none at all: nothing of it can be undone any more. */
export const forgetUndo = () => { past.length = 0 }

/* ---- Solves ---- */
export const write = (solves: Solve[]) => keep(book().write(solves))
/** Newer than the version it replaces, whatever the clock says. */
const version = (solve: Solve, more: Partial<Solve>): Solve => ({ ...solve, ...more, t: Math.max(now(), book().changedAt(solve.id) + 1) })
function edit(solve: Solve, more: Partial<Solve>, quiet = false) {
  write([version(solve, more)])
  if (quiet) return
  const before = Object.fromEntries(Object.keys(more).map((key) => [key, solve[key as keyof Solve]])) as Partial<Solve>
  remember(() => { const here = book().get(solve.id); if (here) write([version(here, before)]) })
}

/** The one on screen, or else the last one. */
export const lastSolve = () => { const { result } = get(); return (result && book().get(result.id)) || line().solves.at(-1) }

export function addSolve(ms: number, p: Penalty, from: { scr: string; c?: string } | null, cross?: string) {
  const list = line(), last = list.solves.at(-1), time = now()
  const before = { one: list.best(1)?.value ?? null, five: list.best(5)?.value ?? null, last: last ? worth(last) : null }
  const solve: Solve = { id: newId(), s: lineId(), at: time, ms, p, scr: from?.scr ?? '', t: time }
  if (from?.c) solve.c = from.c
  const { cross: tracked, crossUsual } = get().options
  // Only where there is a cross to choose.
  if (cross) solve.cross = cross
  else if (tracked && crossBy(crossUsual) && !get().training && eventOf(solve.s).startsWith('333')) solve.cross = crossUsual
  set({ result: { id: solve.id, ...before } })
  write([solve])
  remember(() => { const here = book().get(solve.id); if (here) write([version(here, { gone: true })]); set({ result: null }) })
}
export function mark(p: Penalty, solve = lastSolve()) {
  if (solve && solve.p !== p) edit(solve, { p })
  else if (solve && p) edit(solve, { p: '' })
}
export const setCross = (solve: Solve, key: string) => edit(solve, { cross: solve.cross === key ? undefined : key })
export const setNote = (solve: Solve, note: string) => { if ((solve.note ?? '') !== note.trim()) edit(solve, { note: note.trim() || undefined }) }
const putBack = (solves: Solve[]) => write(solves.map((solve) => version(solve, { gone: undefined })))
export function remove(solve = lastSolve()) {
  if (!solve) return
  write([version(solve, { gone: true })])
  if (get().result?.id === solve.id) set({ result: null })
  const undoing = () => putBack([solve])
  remember(undoing)
  notify(`${shown(solve)} deleted`, 'Undo', () => { const i = past.lastIndexOf(undoing); if (i >= 0) { past.splice(i, 1); undoing() } })
}

/* ---- Going places ---- */
export function go(page: Page) { set({ page, bar: null, sheets: [], ...(page !== 'timer' && { result: null }) }) }
export function setEvent(event: string) {
  const s = get()
  set({ event, session: lastSession.get(event) ?? event, training: null, result: null })
  go(s.page === 'times' ? 'times' : 'timer')
}
const lastSession = new Map<string, string>()
export function setSession(session: string) {
  lastSession.set(eventOf(session), session)
  set({ event: eventOf(session), session, training: null, result: null })
  go(get().page === 'times' ? 'times' : 'timer')
}
export function train(pick: Pick) {
  if (!pick.ids.length) return notify('That set is empty. Tick some cases first.')
  set({ training: pick, result: null, peek: false })
  go('timer')
}
export const trainOne = (key: string) => { const one = caseBy(key)!; train({ set: one.set, name: one.name, ids: [one.id] }) }
export function solveAgain(solve: Solve) {
  const training = solve.s.startsWith('train:')
  if (!training && lineId() !== solve.s) setSession(solve.s)
  close()
  set({ page: 'timer' })
  insert({ scr: solve.scr, ...(solve.c && { c: solve.c }) })
  notify('Same scramble again')
}
export function takeScramble(text: string) { set({ page: 'timer' }); insert({ scr: text }) }
export { step }

/* ---- Settings ---- */
export function setOption<K extends keyof Options>(id: K, value: Options[K]) {
  const more: Change[] = id === 'cross' ? [{ kind: 'options', id: 'crossAsked', item: { id: 'crossAsked', value: true } }] : []
  keep([{ kind: 'options', id, item: { id, value } }, ...more])
}

export function trackCross(touch: boolean) {
  setOption('cross', true)
  const usual = crossBy(get().options.crossUsual)?.name.toLowerCase()
  notify(`${usual ? `New solves are ${usual} now. For another colour` : 'Now'} ${touch ? 'tap it under the time' : 'stop with its letter (W Y R O B G)'}`)
}

/* ---- Sessions ---- */
const change = (next: Change[], before: Change[]) => { keep(next); remember(() => keep(before)) }
const nextOrder = (list: { order: number }[]) => Math.max(0, ...list.map(({ order }) => order)) + 1
export function addSession(event: string, name: string) {
  const id = `${event}:${newId()}`
  change([{ kind: 'sessions', id, item: { id, event, name, order: nextOrder(get().sessions) } }], [{ kind: 'sessions', id, item: null }])
  setSession(id)
}
export function renameSession(id: string, name: string) {
  const was = get().sessions.find((one) => one.id === id) ?? null
  change([{ kind: 'sessions', id, item: { order: 0, ...was, id, event: eventOf(id), name } }], [{ kind: 'sessions', id, item: was }])
}
/** Puts every solve of a session in another one of the same event. The empty one goes, unless it is the event's first. */
export function moveSession(id: string, to: string) {
  const was = get().sessions.find((one) => one.id === id) ?? null, moved = [...book().line(id).solves]
  if (id === to || eventOf(id) !== eventOf(to) || !moved.length) return
  const into = nameOf(to)
  // The solves first: if this stops halfway, they still have a session with a name.
  write(moved.map((solve) => version(solve, { s: to })))
  const goes = was && id !== eventOf(id)
  if (goes) keep([{ kind: 'sessions', id, item: null }])
  lastSession.delete(eventOf(id))
  remember(() => {
    if (goes) keep([{ kind: 'sessions', id, item: was }])
    // As they are now, so what was changed since stays changed.
    write(moved.flatMap(({ id: one }) => { const here = book().get(one); return here?.s === to ? [version(here, { s: id })] : [] }))
    setSession(id)
  })
  close()
  setSession(to)
  notify(`${moved.length.toLocaleString('en')} ${moved.length === 1 ? 'solve' : 'solves'} moved to ${into}`, 'Undo', undo)
}
export function removeSession(id: string) {
  const was = get().sessions.find((one) => one.id === id) ?? null, { solves } = book().line(id), name = was?.name ?? FIRST_NAME
  const gone = [...solves]
  if (was) keep([{ kind: 'sessions', id, item: null }])
  if (gone.length) write(gone.map((solve) => version(solve, { gone: true })))
  if (get().session === id) set({ session: get().event, result: null })
  lastSession.delete(eventOf(id))
  const undoing = () => { if (was) keep([{ kind: 'sessions', id, item: was }]); if (gone.length) putBack(gone); setSession(id) }
  remember(undoing)
  close()
  notify(gone.length ? `${name} and its ${gone.length} ${gone.length === 1 ? 'solve' : 'solves'} deleted` : `${name} deleted`, 'Undo', undo)
}

/* ---- Training sets ---- */
function storeSet(item: TrainingSet, was: TrainingSet | null) { change([{ kind: 'sets', id: item.id, item }], [{ kind: 'sets', id: item.id, item: was }]) }
export function addSet(name: SetName, title: string, ids: string[] = []) {
  const time = now(), item: TrainingSet = { id: newId(), name: title, set: name, cases: Object.fromEntries(ids.map((id) => [id, time])), order: nextOrder(get().sets) }
  storeSet(item, null)
  set({ picked: pickOf(item) })
  return item
}
export function renameSet(id: string, name: string) { const was = get().sets.find((one) => one.id === id); if (was) storeSet({ ...was, name }, was) }
export function removeSet(id: string) {
  const was = get().sets.find((one) => one.id === id)
  if (!was) return
  change([{ kind: 'sets', id, item: null }], [{ kind: 'sets', id, item: was }])
  if (get().training?.id === id) set({ training: null, result: null })
  set({ picked: null })
  close()
  notify(`${was.name} deleted. Its times stay.`, 'Undo', undo)
}
/** What is picked on the page of a set of algorithms. */
export const pickedFor = (name: SetName): Pick => {
  const s = get(), pick = fresh(s.picked, s)
  if (pick?.set === name) return pick
  const first = s.sets.filter((one) => one.set === name).sort((a, b) => a.order - b.order)[0]
  return first ? pickOf(first) : { set: name, name: `My ${name}s`, ids: [] }
}
const freeName = (name: string) => { const taken = new Set(get().sets.map((one) => one.name)); let free = name; for (let i = 2; taken.has(free); i++) free = `${name} ${i}`; return free }
/** Puts cases in, or takes them out. A list that isn't a set yet becomes one. */
export function setCases(pick: Pick, ids: string[], on: boolean) {
  const time = now(), kept = pick.id && get().sets.find((one) => one.id === pick.id)
  // Putting a case in means you are learning it, at least.
  const learning: Change[] = on ? ids.map((id) => `${pick.set} ${id}`).filter((key) => !infoOf(key).state).map((id) => ({ kind: 'cases', id, item: { ...infoOf(id), state: 1 as const } })) : []
  if (learning.length) keep(learning)
  if (!kept) return void addSet(pick.set, freeName(`My ${pick.set}s`), on ? [...pick.ids, ...ids] : pick.ids.filter((id) => !ids.includes(id)))
  const cases = { ...kept.cases }
  for (const id of ids) cases[id] = on ? Math.max(time, Math.abs(cases[id] ?? 0) + 1) : -Math.max(time, Math.abs(cases[id] ?? 0) + 1)
  storeSet({ ...kept, cases }, kept)
  if (get().training?.id === kept.id && !pickOf({ ...kept, cases }).ids.length) set({ training: null, result: null })
}
/** One more case, without leaving the timer. */
export function addToTraining(id: string) {
  const pick = fresh(get().training)
  if (!pick) return
  if (pick.id) setCases(pick, [id], true)
  else set({ training: { ...pick, ids: casesOf(pick.set).map((one) => one.id).filter((one) => one === id || pick.ids.includes(one)) } })
  back()
  const added = get().training
  notify(`${caseBy(`${pick.set} ${id}`)!.name} is in`, 'Undo', () => { if (pick.id) undo(); else if (get().training === added) set({ training: pick }) })
}

/* ---- Cases ---- */
export function setState(key: string, state: 0 | 1 | 2) { const was = infoOf(key); change([{ kind: 'cases', id: key, item: { ...was, state } }], [{ kind: 'cases', id: key, item: was }]) }
export function setMine(key: string, alg: string) {
  const { mine: _, ...was } = infoOf(key)
  keep([{ kind: 'cases', id: key, item: { ...was, ...(alg && { mine: alg }) } }])
}
export function addCheck(key: string, ms: number) { const was = infoOf(key); keep([{ kind: 'cases', id: key, item: { ...was, checks: [...was.checks, { at: now(), ms: Math.round(ms) }].slice(-50) } }]) }
export function dropCheck(key: string) { const was = infoOf(key); keep([{ kind: 'cases', id: key, item: { ...was, checks: was.checks.slice(0, -1) } }]) }

/* ---- Speed check ---- */
export function startCheck(name = get().set, keys?: string[]) {
  const all = casesOf(name).map(({ key }) => key), known = all.filter((key) => infoOf(key).state === 2)
  set({ check: { step: 'intro', set: name, keys: keys ?? (known.length ? known : all), at: 0, got: [] }, sheets: [], bar: null, page: 'algs', set: name })
}
