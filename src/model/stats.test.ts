import { describe, expect, it } from 'vitest'
import { change, crosses, deviation, groups, periods, spread, summary, under } from './stats'
import type { Solve } from './types'

const KEYS = ['w', 'y', 'r']
let n = 0
const solve = (ms: number, more: Partial<Solve> = {}): Solve => ({ id: `s${n++}`, s: '333', at: n, ms, p: '', scr: '', t: 1, ...more })
const day = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).getTime()

it('works out the deviation of a sample', () => {
  expect(deviation([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2.138, 3)
  expect(deviation([5])).toBeNull()
})
it('sums up, with +2 added and DNFs only counted', () => {
  const all = summary([solve(8000), solve(10_000), solve(10_000, { p: '+2' }), solve(20_000), solve(5000, { p: 'dnf' })])!
  expect(all).toMatchObject({ mean: 12_500, median: 11_000, fast: 9500, slow: 14_000, plus2: 0.2, dnf: 0.2, spent: 53_000 })
  expect(summary([solve(1, { p: 'dnf' })])).toBeNull()
})
it('only calls a change sure when it is more than chance', () => {
  const some = (from: number) => Array.from({ length: 50 }, (_, i) => solve(from + (i % 10) * 200))
  expect(change(some(12_000), some(11_000))).toEqual({ by: -1000, sure: true })
  expect(change(some(12_000), some(11_950))).toMatchObject({ sure: false })
  expect(change([solve(1)], some(1))).toBeNull()
})

describe('spread', () => {
  it('counts every time once, and keeps far ones together', () => {
    const values = [...Array.from({ length: 1000 }, (_, i) => 9000 + (i % 40) * 100), 600_000], bins = spread(values)
    expect(bins.reduce((sum, { count }) => sum + count, 0)).toBe(1001)
    expect(bins.length).toBeLessThan(11)
    expect(bins.at(-1)).toMatchObject({ open: 'above' })
    expect(bins[0]).toMatchObject({ from: 9000, open: '' })
  })
  it('takes smaller steps for quick events', () => {
    expect(spread(Array.from({ length: 100 }, (_, i) => 2000 + i * 20)).length).toBeGreaterThan(5)
  })
  it('takes a single time', () => { expect(spread([5000])).toHaveLength(1) })
})
it('says how often a solve is under a time, and a DNF never is', () => {
  const rows = under([...Array.from({ length: 9 }, (_, i) => solve(8500 + i * 500)), solve(1000, { p: 'dnf' })])
  expect(rows.find(({ ms }) => ms === 10_000)?.share).toBe(0.3)
  expect(Math.max(...rows.map(({ share }) => share))).toBeLessThanOrEqual(0.9)
})

describe('cross colours', () => {
  it('compares with the solves around, not with the whole history', () => {
    // From 20 to 10 seconds. Yellow was only tried at the start, and was just as fast.
    const { most, rows } = crosses(Array.from({ length: 1000 }, (_, i) => solve(20_000 - i * 10 + (i % 7) * 100, { cross: i < 100 && i % 5 === 0 ? 'y' : 'w' })), KEYS), yellow = rows[1]
    expect(yellow.mean! - rows[0].mean!).toBeGreaterThan(4000)
    expect(most).toBe('w')
    expect(yellow).toMatchObject({ count: 20, share: 0.02, sure: false })
    expect(Math.abs(yellow.by!)).toBeLessThan(150)
  })
  it('finds one that really is slower', () => {
    const { rows } = crosses(Array.from({ length: 400 }, (_, i) => (i % 10 ? solve(10_000 + (i % 7) * 100, { cross: 'w' }) : solve(11_500 + (i % 7) * 100, { cross: 'r' }))), KEYS)
    expect(rows[2].sure).toBe(true)
    expect(rows[2].by! / 1000).toBeCloseTo(1.5, 1)
    expect(rows[1]).toMatchObject({ count: 0, mean: null, by: null })
  })
  it('compares nothing when there is too little of it', () => {
    expect(crosses([solve(1000, { cross: 'w' }), solve(2000, { cross: 'y' })], KEYS).rows[1]).toMatchObject({ by: null, sure: false })
    expect(crosses([], KEYS).count).toBe(0)
  })
})

describe('periods', () => {
  it('goes by day, week, month or year', () => {
    const unit = (to: number) => periods([solve(1, { at: day(2026, 1, 1) }), solve(1, { at: to })]).unit
    expect([unit(day(2026, 1, 5)), unit(day(2026, 2, 20)), unit(day(2026, 9, 1)), unit(day(2030, 1, 1))]).toEqual(['day', 'week', 'month', 'year'])
  })
  it('keeps empty days, newest first, also where the clock changes', () => {
    const { rows } = periods([solve(10_000, { at: day(2026, 3, 27) }), solve(12_000, { at: day(2026, 3, 27) }), solve(9000, { at: day(2026, 3, 30) })])
    expect(rows.map(({ count, mean }) => [count, mean])).toEqual([[1, 9000], [0, null], [0, null], [2, 11_000]])
  })
  it('starts weeks on Monday and loses none', () => {
    const list = Array.from({ length: 60 }, (_, i) => solve(1000, { at: day(2026, 3, 1 + i) })), { unit, rows } = periods(list)
    expect(unit).toBe('week')
    expect(rows.every(({ from }) => new Date(from).getDay() === 1)).toBe(true)
    expect(rows.reduce((sum, { count }) => sum + count, 0)).toBe(60)
  })
})
it('groups many solves, and leaves out a short rest', () => {
  const { size, list } = groups(Array.from({ length: 1010 }, (_, i) => i), 100)
  expect([size, list.length, list[0]]).toEqual([11, 92, { from: 0, to: 10, middle: 5, fast: 2.5, slow: 7.5 }])
  expect(groups([Infinity, Infinity], 1).list).toEqual([])
})
