/*
 * Keeps what is on screen and what is stored on this device the same. Every change goes through
 * `keep`, and what the account sends through `receive`.
 */
import { Book } from './model/book'
import { newId, type CaseInfo, type Change, type Option, type Session, type TrainingSet } from './model/types'
import { get, notify, set, shelf, USUAL, useSkip, type Options } from './store'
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

/** What couldn't be stored, newest version of each. It is tried again after every change. */
const owed = new Map<string, Change>()
const keyOf = ({ kind, id }: Change) => `${kind} ${id}`
/** Leaving now would lose something. */
const warn = (e: BeforeUnloadEvent) => e.preventDefault()

async function store(changes: Change[]) {
  for (const change of changes) owed.set(keyOf(change), change)
  // By themselves first: one more solve may still fit where a large import didn't.
  await storeChanges(changes)
  for (const change of changes) owed.delete(keyOf(change))
  if (owed.size) await storeChanges([...owed.values()])
  owed.clear()
}

/** Shows and stores changes. */
export function keep(changes: Change[]) {
  if (!changes.length) return
  show(changes)
  line = line.then(() => store(changes)).then(() => {
    if (get().trouble) set({ trouble: '' })
    globalThis.removeEventListener?.('beforeunload', warn)
    askToStay()
    onEdit()
  }).catch((error) => {
    console.error(error)
    const trouble = 'Some changes aren’t stored. The device may be full. Save a copy before you close Skip.'
    // The timer page isn't always what is open.
    if (get().trouble !== trouble) notify(trouble)
    set({ trouble })
    globalThis.addEventListener?.('beforeunload', warn)
  })
}
/** Resolves once everything so far is stored. */
export const flush = () => line

/** Takes in what other devices changed. It is stored already. */
export function receive(changes: Change[]) {
  for (const change of changes) owed.delete(keyOf(change))
  shelf.book.read(changes)
  show(changes)
  void getKnown('offset').then((known) => { offset = known ?? 0 })
}

/** Empties this device. */
export async function wipe() {
  await flush()
  await clearAll()
  owed.clear()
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
