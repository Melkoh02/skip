import { beforeEach, expect, it, vi } from 'vitest'
import type { Change } from './model/types'

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} })
const disk = new Map<string, unknown>(), room = { left: 10 }
vi.mock('./sync/local', () => ({
  getKnown: async () => undefined, setKnown: async () => {}, loadAll: async () => [], clearAll: async () => disk.clear(),
  storeChanges: async (changes: Change[]) => {
    if (changes.length > room.left) throw new Error('QuotaExceededError')
    for (const { id, item } of changes) disk.set(id, item)
  },
}))
const { flush, keep, startKeeping } = await import('./keep')
const { get } = await import('./store')
const option = (id: string, value: string): Change => ({ kind: 'options', id, item: { id, value } })

beforeEach(async () => { vi.spyOn(console, 'error').mockImplementation(() => {}); disk.clear(); room.left = 10; await startKeeping() })

it('keeps saying so until everything that failed is stored', async () => {
  room.left = 2
  keep([option('a', '1'), option('b', '1'), option('c', '1')]); await flush()
  expect(get().trouble).toMatch('aren’t stored')
  expect(get().toast?.text).toBe(get().trouble)
  // A small change still fits, but the large one is not forgotten.
  keep([option('d', '1')]); await flush()
  expect([...disk.keys()]).toEqual(['d'])
  expect(get().trouble).toMatch('aren’t stored')
  // There is room again, and the newest version is the one that is stored.
  room.left = 10
  keep([option('a', '2')]); await flush()
  expect(get().trouble).toBe('')
  expect(Object.fromEntries(disk)).toEqual({ a: { id: 'a', value: '2' }, b: { id: 'b', value: '1' }, c: { id: 'c', value: '1' }, d: { id: 'd', value: '1' } })
})
