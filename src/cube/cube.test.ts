import { expect, it } from 'vitest'
import { CASES, caseBy, casesOf } from './cases'
import { casePicture, moves, netPicture, newCube, apply, solvesCase, undoing } from './cube'

it('has every case once', () => {
  expect([casesOf('PLL').length, casesOf('OLL').length, casesOf('F2L').length]).toEqual([21, 57, 41])
  expect(new Set(CASES.map(({ key }) => key)).size).toBe(119)
  const sum = (set: 'PLL' | 'OLL') => casesOf(set).reduce((total, { odds }) => total + odds, 0)
  expect(sum('PLL')).toBeCloseTo(71 / 72)
  expect(sum('OLL')).toBeCloseTo(215 / 216)
})
it.each(CASES)('$key is solved by its own algorithm, and only that case', (one) => {
  expect(solvesCase(one, one.alg)).toBe(true)
  const other = CASES.filter(({ set, id }) => set === one.set && id !== one.id)[0]
  expect(solvesCase(other, one.alg)).toBe(false)
  expect(casePicture(one)).toContain('<svg')
})
it('accepts another algorithm, from another side, in other writing', () => {
  const sune = caseBy('OLL 27')!
  expect(solvesCase(sune, "y' R' U' R U' R' U2 R")).toBe(false)
  expect(solvesCase(sune, "U2 (R U R' U) R U2 R’")).toBe(true)
  expect(solvesCase(caseBy('PLL T')!, "R U R' U'")).toBe(false)
  expect(solvesCase(sune, 'hello')).toBe(false)
  expect(solvesCase(sune, '')).toBe(false)
})
it('turns any cube there and back', () => {
  for (const n of [2, 3, 4, 5, 6, 7]) {
    const cube = newCube(n), text = "R U2 F' 3Rw Uw' L2 x y' M D"
    apply(cube, text); apply(cube, undoing(text))
    expect(cube.all.every((s) => s.p.join() === s.home.join() && s.d.join() === s.was.join())).toBe(true)
  }
  expect(moves("(R U R') U2")).toEqual(['R', 'U', "R'", 'U2'])
  expect(netPicture(3, 'R').match(/<rect/g)).toHaveLength(54)
})
