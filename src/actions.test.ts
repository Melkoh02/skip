import { beforeEach, expect, it, vi } from 'vitest'

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} })
vi.mock('./sync/local', () => ({ getKnown: async () => undefined, setKnown: async () => {}, loadAll: async () => [], clearAll: async () => {}, storeChanges: async () => {} }))
const { addSolve, setOption } = await import('./actions')
const { startKeeping } = await import('./keep')
const { line, set } = await import('./store')
const made = (cross?: string) => { addSolve(9000, '', { scr: "R U R'" }, cross); return line().solves.at(-1)?.cross }

beforeEach(async () => { await startKeeping(); set({ event: '333', session: '333', training: null }) })

it('gives no colour while cross colours are off', () => expect(made()).toBeUndefined())
it('gives a new solve the usual colour, white at first', () => {
  setOption('cross', true)
  expect(made()).toBe('w')
  expect(made('y')).toBe('y')
  setOption('crossUsual', 'b')
  expect(made()).toBe('b')
  setOption('crossUsual', '')
  expect(made()).toBeUndefined()
})
it('leaves other events and training alone', () => {
  setOption('cross', true)
  set({ event: '222', session: '222' })
  expect(made()).toBeUndefined()
  set({ event: '333', session: '333', training: { set: 'PLL', name: 'Mine', ids: ['T'] } })
  expect(made()).toBeUndefined()
})
