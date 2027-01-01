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

const { addSession, moveSession, undo } = await import('./actions')
const { book, get } = await import('./store')
const times = (id: string) => book().line(id).solves.map(({ ms }) => ms)
/** 3×3 with a solve of its own, and a session with two. */
function two() {
  addSolve(1000, '', null)
  addSession('333', 'Arena')
  const from = get().session
  addSolve(2000, '', null)
  addSolve(3000, '+2', null)
  return from
}
it('moves a session into another, and takes the empty one away', () => {
  const from = two()
  moveSession(from, '333')
  expect([times('333').sort(), times(from)]).toEqual([[1000, 2000, 3000], []])
  expect([get().session, get().sessions]).toEqual(['333', []])
})
it('puts only those back with undo, with what was changed since', () => {
  const from = two()
  moveSession(from, '333')
  const two000 = book().line('333').solves.find(({ ms }) => ms === 2000)!
  book().write([{ ...two000, note: 'later', t: two000.t + 1 }])
  addSolve(4000, '', null)
  undo(); undo()
  expect([times('333'), times(from).sort()]).toEqual([[1000], [2000, 3000]])
  expect(book().get(two000.id)?.note).toBe('later')
  expect([get().session, get().sessions.map(({ name }) => name)]).toEqual([from, ['Arena']])
})
it('keeps the first session of an event, and never mixes events', () => {
  const from = two()
  moveSession('333', '222')
  expect(times('333')).toEqual([1000])
  moveSession('333', from)
  expect([times('333'), times(from).length]).toEqual([[], 3])
})
