/* The parts around the timer, and which of them are on screen. */
import type { Shape } from './host'
import { get, line, notify, set, type State } from './store'

export const PARTS = {
  stats: 'Best, mean and averages under the time',
  after: 'OK, +2 and DNF',
  say: 'Tips and news',
  avg: 'Table of averages',
  list: 'List of times',
  net: 'Scramble picture',
  set: 'Cases you train',
} as const
export type Part = keyof typeof PARTS
export const ALL_PARTS = Object.keys(PARTS) as Part[]

/** Not every window has room for everything. */
export function fits(part: Part, shape: Shape, training: boolean) {
  if (shape === 'mini') return part === 'stats' || part === 'after' || part === 'say'
  if (part === 'avg') return !training && (shape === 'wide' || shape === 'tall')
  if (part === 'net') return !training
  if (part === 'set') return training
  if (part === 'list') return !training || (shape !== 'phone' && shape !== 'flat')
  return true
}
export const isShown = (part: Part, s: Pick<State, 'hide' | 'bare'> = get()) => !s.bare && !s.hide.includes(part)
/** What is beside or under the timer. */
export const railParts = (s: State, shape: Shape) => (['set', 'avg', 'list', 'net'] as const).filter((part) => fits(part, shape, !!s.training) && isShown(part, s) && (part !== 'list' || line(s).solves.length > 0))

export const flipPart = (part: Part) => set(({ hide }) => ({ hide: hide.includes(part) ? hide.filter((one) => one !== part) : [...hide, part] }))

/** Everything but the scramble and the time, away and back. */
export function flipBare() {
  const bare = !(get().bare && get().page === 'timer')
  set({ bare, ...(bare && { page: 'timer', sheets: [], bar: null }) })
  if (bare && !document.documentElement.hasAttribute('data-touch')) notify('Press \\ to bring everything back')
}
