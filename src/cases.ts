/* What is known about each case: how well, how fast, and which algorithm. */
import { caseBy } from './cube/cases'
import type { Case, Solve } from './model/types'
import { book, get, type State } from './store'

export const STATES = ['Not started', 'Learning', 'Known']
export const infoOf = (key: string, s: State = get()) => s.cases[key] ?? { id: key, state: 0 as const, checks: [] }
export const algOf = (one: Case, s: State = get()) => s.cases[one.key]?.mine ?? one.alg
/** The last two speed checks. */
export const speedOf = (key: string, s: State = get()) => infoOf(key, s).checks.at(-1)?.ms ?? null
export const speedBefore = (key: string, s: State = get()) => infoOf(key, s).checks.at(-2)?.ms ?? null

let index = new Map<string, Solve[]>(), indexFor = -1, indexBook: unknown
/** Every solve that trained this case, oldest first. */
export function caseTimes(key: string): Solve[] {
  const { version } = get()
  if (indexFor !== version || indexBook !== book()) {
    index = new Map()
    for (const session of book().sessions()) {
      if (!session.startsWith('train:')) continue
      for (const solve of book().line(session).solves) {
        if (!solve.c) continue
        const some = index.get(solve.c)
        if (some) some.push(solve); else index.set(solve.c, [solve])
      }
    }
    for (const solves of index.values()) solves.sort((a, b) => a.at - b.at)
    indexFor = version
    indexBook = book()
  }
  return index.get(key) ?? []
}

/** How much a case costs in real solves: your time, by how often it comes up. */
export const costOf = (key: string, ms: number) => ms * (caseBy(key)?.odds || 1 / 41)
