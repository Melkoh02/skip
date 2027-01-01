/* What a stretch of solves says: how fast, how steady, how often, and with which cross. */
import { mean, worth } from './averages'
import type { Solve } from './types'

export const finite = (solves: Solve[]) => solves.map(worth).filter(Number.isFinite)
/** The sample standard deviation: about how far one of them is from the mean. */
export function deviation(values: number[]) {
  if (values.length < 2) return null
  const middle = mean(values)
  return Math.sqrt(values.reduce((sum, value) => sum + (value - middle) ** 2, 0) / (values.length - 1))
}
const byTime = (values: number[]) => [...values].sort((a, b) => a - b)
/** The time that this part of a sorted list is faster than, between two of them if need be. */
export function part(sorted: number[], share: number) {
  const at = (sorted.length - 1) * share, low = Math.floor(at)
  return sorted[low] + ((sorted[low + 1] ?? sorted[low]) - sorted[low]) * (at - low)
}

/** DNFs have no time, so they only count as DNFs. */
export function summary(solves: Solve[]) {
  const values = finite(solves), sorted = byTime(values)
  if (!values.length) return null
  return {
    mean: mean(values), deviation: deviation(values), median: part(sorted, 0.5), fast: part(sorted, 0.25), slow: part(sorted, 0.75),
    plus2: solves.filter(({ p }) => p === '+2').length / solves.length, dnf: (solves.length - values.length) / solves.length,
    spent: solves.reduce((sum, { ms }) => sum + ms, 0),
  }
}

/** How much faster (below 0) or slower the second lot is, and whether that is more than chance. */
export function change(before: Solve[], after: Solve[]) {
  const a = finite(before), b = finite(after), da = deviation(a), db = deviation(b)
  if (da === null || db === null) return null
  const by = mean(b) - mean(a)
  return { by, sure: Math.abs(by) > 2 * Math.sqrt(da ** 2 / a.length + db ** 2 / b.length) }
}

const STEPS = [100, 200, 500, 1000, 2000, 5000, 10_000, 15_000, 30_000, 60_000, 120_000, 300_000, 600_000, 1_800_000]
const stepFor = (range: number, most: number) => STEPS.find((step) => range / step <= most) ?? 3_600_000

export type Bin = { from: number; to: number; count: number; /** Also has everything beyond it. */ open: '' | 'below' | 'above' }
/** How many took how long. The few far ones at each end share a bar, so that they don't flatten the rest. Fewer solves get fewer bars. */
export function spread(values: number[]): Bin[] {
  if (!values.length) return []
  const sorted = byTime(values), low = part(sorted, 0.005), high = part(sorted, 0.99), step = stepFor(high - low, Math.min(10, Math.ceil(Math.log2(values.length)) + 3))
  const first = Math.floor(low / step), last = Math.floor(high / step)
  const bins = Array.from({ length: last - first + 1 }, (_, i): Bin => ({ from: (first + i) * step, to: (first + i + 1) * step, count: 0, open: '' }))
  for (const ms of values) bins[Math.max(0, Math.min(bins.length - 1, Math.floor(ms / step) - first))].count++
  if (sorted.at(-1)! >= bins.at(-1)!.to) bins.at(-1)!.open = 'above'
  if (sorted[0] < bins[0].from) bins[0].open = 'below'
  return bins
}

/** How often a solve is under each round time. A DNF never is. */
export function under(solves: Solve[]) {
  const values = finite(solves), sorted = byTime(values)
  if (!values.length) return []
  const low = part(sorted, 0.03), high = part(sorted, 0.97), step = stepFor(high - low, 7), out = []
  for (let ms = Math.ceil((low + 1) / step) * step; ms <= Math.ceil(high / step) * step; ms += step) out.push({ ms, share: values.filter((value) => value < ms).length / solves.length })
  return out
}

/** On each side of a solve. */
const AROUND = 25
/**
 * Each cross colour against the one used most. Its solves are compared with those around them,
 * because a colour tried long ago would look slow only for being from back then.
 */
export function crosses(solves: Solve[], keys: string[]) {
  const all = solves.filter((solve) => solve.cross && Number.isFinite(worth(solve))), of = new Map(keys.map((key) => [key, [] as number[]]))
  for (const solve of all) of.get(solve.cross!)?.push(worth(solve))
  const most = keys.reduce((best, key) => (of.get(key)!.length > of.get(best)!.length ? key : best), keys[0]), main = of.get(most)!
  const sums = [0]
  for (const ms of main) sums.push(sums.at(-1)! + ms)
  const gaps = new Map(keys.map((key) => [key, [] as number[]]))
  let seen = 0
  for (const solve of all) {
    if (solve.cross === most) { seen++; continue }
    const from = Math.max(0, seen - AROUND), to = Math.min(main.length, seen + AROUND)
    if (to - from >= AROUND) gaps.get(solve.cross!)?.push(worth(solve) - (sums[to] - sums[from]) / (to - from))
  }
  return {
    most, count: all.length,
    rows: keys.map((key) => {
      const values = of.get(key)!, gap = gaps.get(key)!, off = deviation(gap), by = gap.length ? mean(gap) : null
      return { key, count: values.length, share: all.length ? values.length / all.length : 0, mean: values.length ? mean(values) : null, by, sure: by !== null && off !== null && gap.length >= 10 && Math.abs(by) > (2 * off) / Math.sqrt(gap.length) }
    }),
  }
}

export type Unit = 'day' | 'week' | 'month' | 'year'
const DAY = 864e5
function startOf(at: number, unit: Unit, more = 0) {
  const d = new Date(at), y = d.getFullYear(), m = d.getMonth()
  return (unit === 'year' ? new Date(y + more, 0) : unit === 'month' ? new Date(y, m + more) : new Date(y, m, d.getDate() - (unit === 'week' ? (d.getDay() + 6) % 7 : 0) + more * (unit === 'week' ? 7 : 1))).getTime()
}
/** How many solves and how fast, per day, week, month or year, newest first. Ones without solves are there too. */
export function periods(solves: Solve[]): { unit: Unit; rows: { from: number; count: number; mean: number | null }[] } {
  if (!solves.length) return { unit: 'day', rows: [] }
  const first = solves[0].at, last = solves.at(-1)!.at, days = (last - first) / DAY, unit: Unit = days <= 12 ? 'day' : days <= 80 ? 'week' : days <= 700 ? 'month' : 'year'
  const lots = new Map<number, Solve[]>()
  for (let from = startOf(first, unit); from <= last; from = startOf(from, unit, 1)) lots.set(from, [])
  for (const solve of solves) lots.get(startOf(solve.at, unit))?.push(solve)
  return { unit, rows: [...lots].map(([from, some]) => { const values = finite(some); return { from, count: some.length, mean: values.length ? mean(values) : null } }).reverse() }
}

/** Too many solves to draw one by one: the middle of each group, and where half of it lies. */
export function groups(values: number[], most: number) {
  const size = Math.max(1, Math.ceil(values.length / most)), out = []
  for (let from = 0; from < values.length; from += size) {
    const some = byTime(values.slice(from, from + size).filter(Number.isFinite))
    // A short rest at the end says too little to draw.
    if (some.length && (some.length > size / 4 || !from)) out.push({ from, to: Math.min(values.length, from + size) - 1, middle: part(some, 0.5), fast: part(some, 0.25), slow: part(some, 0.75) })
  }
  return { size, list: out }
}
