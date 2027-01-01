/* Makes sure what comes from a file, the account or an older version is what the app expects. */
import type { Block, CaseInfo, Check, Edits, Item, Items, Kind, Option, Session, Solve, TrainingSet } from './types'

type Raw = Record<string, unknown>
const text = (value: unknown, most = 200) => (typeof value === 'string' ? value.slice(0, most) : '')
const whole = (value: unknown, most = 1e15) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.min(Math.round(value), most) : null)
const list = (value: unknown): Raw[] => (Array.isArray(value) ? value.filter((one) => one && typeof one === 'object') : [])
const SETS = ['PLL', 'OLL', 'F2L']

export function cleanSolve(raw: Raw): Solve | null {
  const ms = whole(raw.ms, 864e6), at = whole(raw.at), id = text(raw.id, 64), s = text(raw.s, 80)
  if (ms === null || at === null || !id || !s) return null
  const solve: Solve = { id, s, at, ms, p: raw.p === '+2' || raw.p === 'dnf' ? raw.p : '', scr: text(raw.scr, 6000), t: whole(raw.t) ?? at }
  const cross = text(raw.cross, 1), note = text(raw.note, 500), c = text(raw.c, 20)
  if (cross && 'wyrobg'.includes(cross)) solve.cross = cross
  if (note) solve.note = note
  if (c) solve.c = c
  if (raw.gone === true) solve.gone = true
  return solve
}
const solves = (value: unknown) => list(value).map(cleanSolve).filter((one) => one !== null)

const CLEAN: { [K in Kind]: (raw: Raw, id: string) => Items[K] | null } = {
  blocks: (raw, id): Block => ({ id, device: text(raw.device), solves: solves(raw.solves) }),
  edits: (raw, id): Edits | null => (text(raw.block) ? { id, device: text(raw.device), block: text(raw.block), solves: solves(raw.solves) } : null),
  sessions: (raw, id): Session | null => (text(raw.event) && text(raw.name) ? { id, event: text(raw.event), name: text(raw.name, 40), order: whole(raw.order) ?? 0 } : null),
  sets: (raw, id): TrainingSet | null => {
    if (!SETS.includes(text(raw.set))) return null
    const cases = Object.entries((raw.cases ?? {}) as Raw).filter((one): one is [string, number] => typeof one[1] === 'number')
    return { id, name: text(raw.name, 40) || 'Training set', set: raw.set as TrainingSet['set'], cases: Object.fromEntries(cases), order: whole(raw.order) ?? 0 }
  },
  cases: (raw, id): CaseInfo => {
    const checks = list(raw.checks).map(({ at, ms }): Check => ({ at: whole(at) ?? 0, ms: whole(ms) ?? 0 })).filter(({ ms }) => ms > 0)
    const mine = text(raw.mine, 300)
    return { id, state: raw.state === 1 || raw.state === 2 ? raw.state : 0, checks, ...(mine && { mine }) }
  },
  options: (raw, id): Option | null => (['string', 'number', 'boolean'].includes(typeof raw.value) ? { id, value: raw.value as Option['value'] } : null),
}
export function cleanItem<K extends Kind>(kind: K, raw: unknown): Items[K] | null {
  if (!raw || typeof raw !== 'object') return null
  const id = text((raw as Raw).id, 128)
  return id ? CLEAN[kind](raw as Raw, id) : null
}

/** The same item changed on two devices, where both changes should stay. */
export function merged(kind: Kind, kept: Item, lost: Item): Item | null {
  if (kind === 'sets') {
    const a = kept as TrainingSet, b = lost as TrainingSet, cases = { ...a.cases }
    for (const [id, when] of Object.entries(b.cases)) if (Math.abs(when) > Math.abs(cases[id] ?? 0)) cases[id] = when
    return { ...a, cases }
  }
  if (kind === 'cases') {
    const a = kept as CaseInfo, had = new Set(a.checks.map(({ at }) => at))
    return { ...a, checks: [...a.checks, ...(lost as CaseInfo).checks.filter(({ at }) => !had.has(at))].sort((x, y) => x.at - y.at) }
  }
  return null
}
