/*
 * Keeps what is on screen and what is stored on this device the same. Every change goes through
 * `keep`, and what the account sends through `receive`.
 */
import { Book } from './model/book'
import { newId, type CaseInfo, type Change, type Option, type Session, type TrainingSet } from './model/types'
import { get, set, shelf, USUAL, useSkip, type Options } from './store'
import { clearAll, getKnown, loadAll, setKnown, storeChanges } from './sync/local'

let line: Promise<unknown> = Promise.resolve()
let onEdit = () => {}
/** Called after changes are stored. */
export const whenEdited = (callback: () => void) => { onEdit = callback }

let offset = 0
/** The time, put right when the account has told how far this device's clock is off. */
export const now = () => Date.now() + offset

const put = <T extends { id: string }>(list: T[], id: string, item: T | null) => (item ? (list.some((one) => one.id === id) ? list.map((one) => (one.id === id ? item : one)) : [...list, item]) : list.filter((one) => one.id !== id))

/** Puts changes on screen. Solves are in the book already, or go there first. */
function show(changes: Change[]) {
  let { sessions, sets, cases, options, version } = get()
  for (const { kind, id, item } of changes) {
    if (kind === 'sessions') sessions = put(sessions, id, item as Session | null)
    else if (kind === 'sets') sets = put(sets, id, item as TrainingSet | null)
    else if (kind === 'cases') { cases = { ...cases }; if (item) cases[id] = item as CaseInfo; else delete cases[id] }
    else if (kind === 'options') { if (id in USUAL) options = { ...options, [id]: item ? (item as Option).value : USUAL[id as keyof Options] } }
    else version++
  }
  set({ sessions, sets, cases, options, version })
}

async function read() {
  const device = (await getKnown('device')) ?? newId().slice(0, 8)
  await setKnown('device', device)
  offset = (await getKnown('offset')) ?? 0
  shelf.book = new Book(device)
  const changes = await loadAll()
  shelf.book.read(changes)
  set({ sessions: [], sets: [], cases: {}, options: USUAL })
  show(changes)
  set((s) => ({ version: s.version + 1 }))
}

export async function startKeeping() {
  try {
    await read()
  } catch (error) {
    console.error(error)
    shelf.book = new Book(newId().slice(0, 8))
    set({ trouble: 'This browser doesn’t let Skip keep anything. Private windows often don’t.' })
  }
  set({ ready: true })
}

/** Shows and stores changes. */
export function keep(changes: Change[]) {
  if (!changes.length) return
  show(changes)
  line = line.then(() => storeChanges(changes)).then(() => {
    if (get().trouble) set({ trouble: '' })
    askToStay()
    onEdit()
  }).catch((error) => {
    console.error(error)
    set({ trouble: 'Your last changes couldn’t be kept. The device may be full. Save a copy.' })
  })
}
/** Resolves once everything so far is stored. */
export const flush = () => line

/** Takes in what other devices changed. It is stored already. */
export function receive(changes: Change[]) {
  shelf.book.read(changes)
  show(changes)
  void getKnown('offset').then((known) => { offset = known ?? 0 })
}

/** Empties this device. */
export async function wipe() {
  await flush()
  await clearAll()
  useSkip.setState({ training: null, picked: null, result: null, sheets: get().sheets.filter(({ kind }) => kind === 'account'), event: '333', session: '333' })
  await read()
}

let asked = false
/** Asks the browser not to clear the solves when it runs short of room. */
function askToStay() {
  if (asked) return
  asked = true
  void navigator.storage?.persist?.().catch(() => {})
}
