import { expect, it } from 'vitest'
import { arranged, finder } from './find'
import type { Solve } from './types'

const day = (text: string) => +new Date(`${text}T12:00:00`)
const solve = (ms: number, at: string, more: Partial<Solve> = {}): Solve => ({ id: `${ms}`, s: '333', at: day(at), ms, p: '', scr: "R2 U F2 D' B2", t: 1, ...more })
const solves = [
  solve(12340, '2025-08-20'), solve(12990, '2026-03-02', { note: 'Lucky PLL skip' }), solve(9870, '2026-08-20', { p: '+2' }), solve(15000, '2026-08-21', { p: 'dnf', scr: "F R U R' U' F'" }),
  solve(72500, '2026-12-31', { cross: 'y', c: 'PLL T' }), solve(11000, '2027-01-01'),
]
const now = new Date(day('2027-01-01'))
const found = (text: string) => { const test = finder(text, now)!; return solves.flatMap((one, i) => (test(one, i) ? [i + 1] : [])) }

it.each<[string, number[]]>([
  ['12', [1, 2]], ['12.3', [1]], ['12,34', [1]], ['11.87', [3]], ['1:12', [5]], ['#4', [4]], ['<12', [3, 6]], ['>12.5', [2, 5]], ['>1:10', [5]], ['+2', [3]], ['dnf', [4]],
  ['2026', [2, 3, 4, 5]], ['2026-08', [3, 4]], ['2026-08-20', [3]], ['august', [1, 3, 4]], ['20 aug', [1, 3]], ['aug 2026', [3, 4]], ['today', [6]], ['yesterday', [5]],
  ['lucky', [2]], ['skip pll', [2]], ["R U R'", [4]], ['r u r’', [4]], ['U F2 D', []], ["U F2 D'", [1, 2, 3, 5, 6]], ['yellow', [5]], ['pll t', [5]], ['nothing like it', []],
])('finds “%s”', (text, places) => expect(found(text)).toEqual(places))
it('has nothing to look for in an empty field', () => expect(finder('  ')).toBeNull())
it('puts them in order, with a DNF last', () => {
  expect(arranged(solves, '', 'new')).toBeNull()
  expect(arranged(solves, '', 'old')).toEqual([0, 1, 2, 3, 4, 5])
  expect(arranged(solves, '', 'fast')).toEqual([5, 2, 0, 1, 4, 3])
  expect(arranged(solves, '', 'slow')).toEqual([4, 1, 0, 2, 5, 3])
  expect(arranged(solves, 'aug', 'new')).toEqual([3, 2, 0])
})
