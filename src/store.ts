import { create } from 'zustand'
import { Book } from './model/book'
import { FIRST_NAME, eventOf } from './model/events'
import type { CaseInfo, Session, SetName, TrainingSet } from './model/types'
import { casesOf } from './cube/cases'
import type { Incoming } from './model/files'
import type { Part } from './parts'

export type Options = {
  inspect: 'off' | 'on' | 'voice'
  cross: boolean
  /** The cross colour a new solve gets by itself, or nothing. */
  crossUsual: string
  /** Milliseconds to hold before it is ready. */
  hold: number
  live: 'hundredths' | 'seconds' | 'hidden'
  /** Whether a mouse starts and stops the timer, like a finger does. */
  mouse: boolean
  order: 'even' | 'weak'
  /** Whether the question about cross colours was asked. */
  crossAsked: boolean
}
export const USUAL: Options = { inspect: 'off', cross: false, crossUsual: 'w', hold: 300, live: 'hundredths', mouse: false, order: 'even', crossAsked: false }

export type Page = 'timer' | 'times' | 'algs'
/** Cases to train: a kept set, or just a list for now. */
export type Pick = { set: SetName; name: string; id?: string; ids: string[] }
export type Sheet =
  | { kind: 'what' } | { kind: 'solve'; id: string } | { kind: 'average'; size: number; end: number } | { kind: 'case'; key: string; typed?: string } | { kind: 'add' }
  | { kind: 'settings' } | { kind: 'you' } | { kind: 'account' } | { kind: 'keys' } | { kind: 'import'; found: Incoming } | { kind: 'net' }
  | { kind: 'session'; id: string } | { kind: 'set'; id: string }
  | { kind: 'name'; title: string; value: string; done: (name: string) => void }
export type Check = { step: 'intro' | 'wait' | 'going' | 'result'; set: SetName; keys: string[]; at: number; got: { key: string; ms: number }[] }

/** Kept on this device only. */
export type Place = { page: Page; event: string; session: string; set: SetName; span: number; hands: 'one' | 'two'; backedUp: number; /** Parts of the timer page that are off. */ hide: Part[] }
export type State = Place & {
  ready: boolean
  trouble: string
  /** Skip is open in another window. */
  elsewhere: boolean
  /** The timer is in the small window on top. */
  small: boolean
  /** Goes up whenever a solve changes. The solves themselves are in `book`. */
  version: number
  sessions: Session[]
  sets: TrainingSet[]
  cases: Record<string, CaseInfo>
  options: Options
  training: Pick | null
  picked: Pick | null
  /** The solve that was just made, and the bests before it. */
  result: { id: string; one: number | null; five: number | null; last: number | null } | null
  peek: boolean
  scramble: { scr: string; c?: string } | null
  sheets: Sheet[]
  bar: string | null
  /** What to find among the solves of one session, on the Times page. */
  find: { line: string; text: string }
  check: Check | null
  toast: { text: string; name?: string; act?: () => void; n: number } | null
  focused: boolean
  /** Only the scramble and the time. Not kept, so opening Skip again always brings the rest back. */
  bare: boolean
}

const PLACE = 'skip-place'
const START: Place = { page: 'timer', event: '333', session: '333', set: 'PLL', span: 100, hands: 'one', backedUp: 0, hide: [] }
function readPlace(): Place {
  try {
    const kept = JSON.parse(localStorage.getItem(PLACE) ?? '{}') as Partial<Place>
    return { ...START, ...kept, hide: Array.isArray(kept.hide) ? kept.hide : [], page: 'timer', session: eventOf(kept.session ?? '') === kept.event ? kept.session! : kept.event ?? '333' }
  } catch { return START }
}

export const useSkip = create<State>(() => ({
  ...readPlace(), ready: false, trouble: '', elsewhere: false, small: false, version: 0, sessions: [], sets: [], cases: {}, options: USUAL, training: null, picked: null,
  result: null, peek: false, scramble: null, sheets: [], bar: null, find: { line: '', text: '' }, check: null, toast: null, focused: true, bare: false,
}))
export const get = useSkip.getState
export const set = useSkip.setState
useSkip.subscribe((now, was) => {
  const keys = Object.keys(START) as (keyof Place)[]
  if (keys.every((key) => now[key] === was[key])) return
  try { localStorage.setItem(PLACE, JSON.stringify(Object.fromEntries(keys.map((key) => [key, now[key]])))) } catch { /* It starts at 3×3 next time. */ }
})

export const shelf = { book: new Book('') }
export const book = () => shelf.book

/** Where solves go and come from right now. */
export const lineId = (s: { training: Pick | null; session: string } = get()) => (s.training ? `train:${s.training.id ?? s.training.set}` : s.session)
export const line = (s: State = get()) => book().line(lineId(s))
export const eventNow = (s: State = get()) => (s.training ? '333' : s.event)

export const nameOf = (id: string, sessions = get().sessions) => sessions.find((one) => one.id === id)?.name ?? (id.includes(':') ? 'Older solves' : FIRST_NAME)
/** The sessions of an event, its first one always among them, and any that still has solves. */
export function sessionsOf(event: string, s: State = get()) {
  const ids = new Set([event, ...s.sessions.filter((one) => one.event === event).sort((a, b) => a.order - b.order).map(({ id }) => id), ...book().sessions().filter((id) => eventOf(id) === event)])
  return [...ids].map((id) => ({ id, name: nameOf(id, s.sessions), count: book().line(id).solves.length }))
}

const order = (name: SetName, ids: string[]) => casesOf(name).filter((one) => ids.includes(one.id)).map(({ id }) => id)
export const pickOf = (one: TrainingSet): Pick => ({ set: one.set, name: one.name, id: one.id, ids: order(one.set, Object.entries(one.cases).filter(([, when]) => when > 0).map(([id]) => id)) })
/** A kept set may have changed since it was picked. */
export function fresh(pick: Pick | null, s: State = get()): Pick | null {
  if (!pick?.id) return pick
  const kept = s.sets.find((one) => one.id === pick.id)
  return kept ? pickOf(kept) : null
}

let n = 0
export const notify = (text: string, name?: string, act?: () => void) => set({ toast: { text, name, act, n: ++n } })
export const open = (sheet: Sheet) => set((s) => ({ sheets: [...s.sheets, sheet], bar: null }))
export const only = (sheet: Sheet) => set({ sheets: [sheet], bar: null })
export const back = () => set((s) => ({ sheets: s.sheets.slice(0, -1) }))
export const close = () => set({ sheets: [], bar: null })
