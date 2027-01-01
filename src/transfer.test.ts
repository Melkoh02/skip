import { beforeEach, expect, it, vi } from 'vitest'

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} })
vi.mock('./sync/local', () => ({ getKnown: async () => undefined, setKnown: async () => {}, loadAll: async () => [], clearAll: async () => {}, storeChanges: async () => {} }))
const { removeSession } = await import('./actions')
const { startKeeping } = await import('./keep')
const { into } = await import('./model/files')
const { book, get, set } = await import('./store')
const { bringIn, openFile } = await import('./transfer')

const FILE = JSON.stringify([
  ...Array.from({ length: 300 }, (_, i) => ({ id: `a${i}`, time: 9000 + i, penalty: '', scramble: "R U R'", event: '333', date: 17e11 + i * 6e4, crossColor: 'w' })),
  { id: 'b', time: 5000, penalty: '+2', scramble: "R U R'", event: 'skewb', date: 17e11 },
])
/** Opens the file, and adds it to the places given, or else to where it goes by itself. */
async function bring(places: Record<string, string> = {}) {
  await openFile(new File([FILE], 'solvearena.json'))
  const sheet = get().sheets.at(-1)
  if (sheet?.kind !== 'import') throw new Error('Not opened')
  const groups = sheet.found.groups.filter(({ solves }) => solves.length)
  bringIn(sheet.found, groups.map((group) => into(group, places[group.session] ?? group.session)))
  return groups.length
}
const count = (id: string) => book().line(id).solves.length

beforeEach(async () => { await startKeeping(); set({ event: '333', session: '333', training: null, sheets: [] }) })

it('makes a session of its own when nobody chooses', async () => {
  await bring()
  expect([count('333:solvearena'), count('333'), count('skewb:solvearena')]).toEqual([300, 0, 1])
  expect(get().session).toBe('333:solvearena')
  expect(get().sessions.map(({ id }) => id).sort()).toEqual(['333:solvearena', 'skewb:solvearena'])
})
it('adds to the session that was chosen, without making another', async () => {
  await bring({ '333:solvearena': '333' })
  expect([count('333'), count('333:solvearena'), count('skewb:solvearena')]).toEqual([300, 0, 1])
  expect(get().session).toBe('333')
  expect(get().sessions.map(({ id }) => id)).toEqual(['skewb:solvearena'])
})
it('brings solves back in another session after theirs was deleted', async () => {
  await bring()
  removeSession('333:solvearena')
  expect(count('333:solvearena')).toBe(0)
  await bring({ '333:solvearena': '333' })
  expect([count('333'), count('333:solvearena')]).toEqual([300, 0])
  expect(await bring()).toBe(0)
  // The same after a reload, from what was stored.
  const { Book } = await import('./model/book'), again = new Book('z'), rows = (book() as unknown as { blocks: Map<string, never>; edits: Map<string, never> })
  again.read([...[...rows.blocks].map(([id, item]) => ({ kind: 'blocks' as const, id, item })), ...[...rows.edits].map(([id, item]) => ({ kind: 'edits' as const, id, item }))])
  expect([again.line('333').solves.length, again.line('333:solvearena').solves.length]).toEqual([300, 0])
})
it('does the same on a device that didn’t import them first', async () => {
  const { Book } = await import('./model/book')
  await bring()
  const rows = new Book('other').write(book().every())
  await startKeeping()
  book().read(rows)
  expect(count('333:solvearena')).toBe(300)
  removeSession('333:solvearena')
  await bring({ '333:solvearena': '333' })
  expect([count('333'), count('333:solvearena')]).toEqual([300, 0])
})
