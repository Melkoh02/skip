import type { Solve } from './types'

/** What a solve counts as, in milliseconds. */
export const worth = (solve: Pick<Solve, 'ms' | 'p'>) => (solve.p === 'dnf' ? Infinity : solve.ms + (solve.p === '+2' ? 2000 : 0))

/** Singles are cut to hundredths, as the rules say. */
export function clip(ms: number) {
  if (!Number.isFinite(ms)) return 'DNF'
  const hundredths = Math.floor(ms / 10 + 1e-6), hours = Math.floor(hundredths / 360000), minutes = Math.floor(hundredths / 6000) % 60, seconds = ((hundredths % 6000) / 100).toFixed(2)
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds.padStart(5, '0')}` : minutes ? `${minutes}:${seconds.padStart(5, '0')}` : seconds
}
/** Averages are rounded to hundredths. */
export const rounded = (ms: number | null | undefined) => (ms == null ? '–' : clip(Math.round(ms / 10) * 10))
export const shown = (solve: Pick<Solve, 'ms' | 'p'>) => clip(worth(solve)) + (solve.p === '+2' ? '+' : '')

/** How many are left out at each end. */
export const cutFor = (size: number) => (size <= 3 ? 0 : size <= 12 ? 1 : Math.ceil(size * 0.05))
export const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length

export function averageOf(values: number[]) {
  const cut = cutFor(values.length)
  return cut ? mean([...values].sort((a, b) => a - b).slice(cut, values.length - cut)) : mean(values)
}

/** Where `value` goes in a sorted list. */
function place(sorted: number[], value: number) {
  let low = 0, high = sorted.length
  while (low < high) { const middle = (low + high) >> 1; if (sorted[middle] < value) low = middle + 1; else high = middle }
  return low
}

type Run = { values: number[]; /** For each solve, where the best up to there ended. -1 is none yet. */ best: number[] }

/** The solves of one session in order, with every average worked out once and kept. */
export class Timeline {
  solves: Solve[] = []
  private runs = new Map<number, Run>()

  constructor(solves: Solve[] = []) { this.solves = solves }

  /** Everything from here on may have changed. */
  changedFrom(index: number) {
    for (const run of this.runs.values()) { run.values.length = Math.min(run.values.length, index); run.best.length = run.values.length }
  }

  /** The average that ends at each solve. NaN where there aren't enough yet. */
  private run(size: number): Run {
    let run = this.runs.get(size)
    if (!run) this.runs.set(size, run = { values: [], best: [] })
    const { solves } = this, { values, best } = run
    if (values.length === solves.length) return run
    const cut = cutFor(size), start = values.length, window: number[] = []
    for (let i = Math.max(0, start - size + 1); i < start; i++) { const value = worth(solves[i]); window.splice(place(window, value), 0, value) }
    for (let i = start; i < solves.length; i++) {
      const value = worth(solves[i])
      window.splice(place(window, value), 0, value)
      if (window.length > size) window.splice(place(window, worth(solves[i - size])), 1)
      let result = NaN
      if (window.length === size) {
        let sum = 0
        for (let j = cut; j < size - cut; j++) sum += window[j]
        result = size === 1 ? value : sum / (size - 2 * cut)
      }
      values.push(result)
      const before = best[i - 1] ?? -1
      best.push(Number.isFinite(result) && (before < 0 || result < values[before]) ? i : before)
    }
    return run
  }

  /** The average that ends at this solve, or nothing when there aren't enough. */
  at(size: number, index = this.solves.length - 1): number | null {
    const value = this.run(size).values[index]
    return value === undefined || Number.isNaN(value) ? null : value
  }
  /** The best one so far, and the solve it ends at. */
  best(size: number, upTo = this.solves.length - 1): { value: number; end: number } | null {
    const { values, best } = this.run(size), end = best[upTo] ?? -1
    return end < 0 ? null : { value: values[end], end }
  }
}

/** What the next solve has to be for a best ao5, in words. */
/** As text, the way people paste them: the time, then the scramble. */
export const solveText = (solve: Solve) => [shown(solve), solve.scr.replace(/\n/g, ' ')].filter(Boolean).join('   ') + (solve.note ? `\n${solve.note}` : '')
/** The solves an average leaves out. */
export function leftOut(solves: Solve[]) {
  const cut = cutFor(solves.length), sorted = [...solves].sort((a, b) => worth(a) - worth(b))
  return new Set(cut ? [...sorted.slice(0, cut), ...sorted.slice(-cut)] : [])
}
export function averageText(size: number, value: number | null, solves: Solve[]) {
  const out = leftOut(solves)
  return [`${size === 3 ? 'mo3' : `ao${size}`}: ${rounded(value)}`, '', ...solves.map((solve, i) => `${i + 1}. ${out.has(solve) ? `(${shown(solve)})` : shown(solve)}   ${solve.scr.replace(/\n/g, ' ')}`.trimEnd())].join('\n')
}

export function target(line: Timeline): string {
  const { solves } = line, best = line.best(5)
  if (solves.length < 9 || !best) return ''
  const last = solves.slice(-4).map(worth).sort((a, b) => a - b)
  if (mean(last.slice(0, 3)) >= best.value) return ''
  if (mean(last.slice(1)) < best.value) return 'Any time beats your best ao5'
  return `${clip(3 * best.value - last[1] - last[2] - 10)} or faster beats your best ao5`
}
