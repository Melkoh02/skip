import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Book } from '../model/book'
import type { Change, Session, Solve, TrainingSet } from '../model/types'
import { RefusedError, type Cloud, type SyncStatus } from './engine'
import { FakeCloud } from './fake-cloud'

type Local = typeof import('./local')

/** A device: its own database, its own copy of the code, and what it has on screen. */
async function device(cloud: FakeCloud, name: string) {
  vi.resetModules()
  const store = new IDBFactory()
  vi.stubGlobal('indexedDB', store)
  const local: Local = await import('./local'), engineCode = await import('./engine')
  await local.pendingCount()
  let book = new Book(name)
  const items = new Map<string, Change>(), statuses: SyncStatus[] = []
  const show = (changes: Change[]) => { book.read(changes); for (const change of changes) if (change.item) items.set(`${change.kind} ${change.id}`, change); else items.delete(`${change.kind} ${change.id}`) }
  // Each device has its own copy of the code, so it only knows its own kind of refusal.
  const reached: Cloud = {
    fetchSince: (...given) => cloud.fetchSince(...given),
    commit: (docs) => cloud.commit(docs).catch((error) => { throw error instanceof RefusedError ? new engineCode.RefusedError(error.message) : error }),
    listen: (...given) => cloud.listen(...given),
    clockOffset: () => cloud.clockOffset(),
  }
  const make = () => new engineCode.SyncEngine(reached, show, (status) => statuses.push(status))
  let engine = make()
  const one = {
    local, statuses, skew: 0,
    get solves() { return book.line('333').solves },
    item: <T>(key: string) => items.get(key)?.item as T | undefined,
    times: () => book.line('333').solves.map(({ ms, p, note }) => `${ms}${p}${note ?? ''}`).sort(),
    timesIn: (session: string) => book.line(session).solves.map(({ ms }) => `${ms}`).sort(),
    move: (from: string, to: string) => book.write(book.line(from).solves.map((solve) => ({ ...solve, s: to, t: Date.now() }))),
    async keep(...changes: Change[]) { show(changes); await local.storeChanges(changes, Date.now() + one.skew) },
    async solve(id: string, ms: number, at = ms) { await local.storeChanges(book.write([{ id, s: '333', at, ms, p: '', scr: "R U R'", t: Date.now() + one.skew }]), Date.now() + one.skew) },
    async edit(id: string, more: Partial<Solve>) { await local.storeChanges(book.write([{ ...book.get(id)!, ...more, t: Math.max(Date.now() + one.skew, book.changedAt(id) + 1) }]), Date.now() + one.skew) },
    sync: () => engine.sync(),
    changed: () => engine.changed(),
    async restart() { await engine.stop(); engine = make() },
    /** As if the page was opened again. */
    async reopen() { await one.restart(); book = new Book(name); items.clear(); show(await local.loadAll()) },
    stop: () => engine.stop(),
  }
  return one
}

let cloud: FakeCloud, made: { stop: () => Promise<void> }[] = []
const devices = async (count: number) => { const all = []; for (let i = 0; i < count; i++) all.push(await device(cloud, 'abcd'[i])); made.push(...all); return all }
beforeEach(() => { cloud = new FakeCloud() })
afterEach(async () => { vi.useRealTimers(); await Promise.all(made.map((one) => one.stop())); made = [] })

it('joins what two devices already had', async () => {
  const [a, b] = await devices(2)
  for (let i = 0; i < 300; i++) await a.solve(`a${i}`, 10000 + i)
  await b.solve('b', 9000)
  await a.sync(); await b.sync(); await a.sync()
  await vi.waitFor(() => expect(a.solves).toHaveLength(301))
  expect(b.solves).toHaveLength(301)
  expect(a.solves[0].ms).toBe(9000)
  await b.reopen()
  expect(b.solves).toHaveLength(301)
  expect(a.statuses.at(-1)).toBe('synced')
})

it('solves on two devices at once without internet, and keeps all of them', async () => {
  const [a, b] = await devices(2)
  await a.solve('first', 1000); await a.sync(); await b.sync()
  cloud.online = false
  for (let i = 0; i < 20; i++) { await a.solve(`a${i}`, 2000 + i); await b.solve(`b${i}`, 3000 + i) }
  await a.sync(); await b.sync()
  expect(a.statuses.at(-1)).toBe('waiting')
  expect(a.solves).toHaveLength(21)
  cloud.online = true
  await a.sync(); await b.sync(); await a.sync()
  await vi.waitFor(() => { expect(a.times()).toEqual(b.times()); expect(a.solves).toHaveLength(41) })
})

it('deletes on one while the other writes a comment: the later one wins on both', async () => {
  for (const deletesLast of [true, false]) {
    const [a, b] = await devices(2)
    await a.solve('x', 1000); await a.solve('y', 2000); await a.sync(); await b.sync()
    a.skew = deletesLast ? 1000 : 0
    b.skew = deletesLast ? 0 : 1000
    await a.edit('x', { gone: true }); await b.edit('x', { note: 'hi' })
    await a.sync(); await b.sync(); await a.restart(); await a.sync()
    await vi.waitFor(() => expect(a.times()).toEqual(deletesLast ? ['2000'] : ['1000hi', '2000']))
    expect(b.times()).toEqual(a.times())
    cloud = new FakeCloud()
  }
})

it('changes another device’s solve without touching its block', async () => {
  const [a, b] = await devices(2)
  await a.solve('x', 1000); await a.sync(); await b.sync()
  await b.edit('x', { p: '+2' }); await b.sync()
  // The owner goes on at the same time.
  await a.solve('z', 3000); await a.sync()
  await vi.waitFor(() => expect(a.times()).toEqual(['1000+2', '3000']))
  await vi.waitFor(() => expect(b.times()).toEqual(['1000+2', '3000']))
  await a.edit('x', { p: 'dnf' }); await a.sync()
  await vi.waitFor(() => expect(b.times()).toEqual(['1000dnf', '3000']))
  await b.reopen()
  expect(b.times()).toEqual(['1000dnf', '3000'])
})

it('copes with a clock that is a year off', async () => {
  const [a, b] = await devices(2)
  a.skew = 365 * 864e5
  cloud.offset = 0
  await a.solve('x', 1000); await a.sync(); await b.sync()
  await b.edit('x', { p: 'dnf' }); await b.sync(); await a.restart(); await a.sync()
  await vi.waitFor(() => expect(a.times()).toEqual(['1000dnf']))
  expect(a.statuses.at(-1)).toBe('synced')
})

it('keeps what is added after the clock went an hour ahead and back', async () => {
  const [a, b] = await devices(2)
  await a.solve('w', 500); await a.sync()
  a.skew = 36e5
  await a.solve('x', 1000); await a.sync()
  // The clock is right again, and all of them are in the same block.
  a.skew = 0
  await a.restart()
  await a.solve('y', 2000); await a.sync(); await b.sync()
  await vi.waitFor(() => expect(b.times()).toEqual(['1000', '2000', '500']))
  await a.reopen()
  expect(a.times()).toEqual(['1000', '2000', '500'])
})

const session = (name: string): Change => ({ kind: 'sessions', id: '333:x', item: { id: '333:x', event: '333', name, order: 1 } })
it('takes the later name of a session, and hears that it is gone', async () => {
  const [a, b] = await devices(2)
  await a.keep(session('Old')); await a.sync(); await b.sync()
  b.skew = 10
  await a.keep(session('New')); await b.keep(session('Newer'))
  await b.sync(); await a.sync()
  await vi.waitFor(() => expect(a.item<Session>('sessions 333:x')!.name).toBe('Newer'))
  await a.keep({ kind: 'sessions', id: '333:x', item: null }); await a.sync()
  await vi.waitFor(() => expect(b.item('sessions 333:x')).toBeUndefined())
})

it('keeps a case that was put in on each of two devices', async () => {
  const [a, b] = await devices(2), set = (cases: Record<string, number>): Change => ({ kind: 'sets', id: 's', item: { id: 's', name: 'Mine', set: 'PLL', order: 1, cases } })
  await a.keep(set({ T: 1, H: 1 })); await a.sync(); await b.sync()
  cloud.online = false
  await a.keep(set({ T: 1, H: 1, F: 10 })); await b.keep(set({ T: 1, H: -12, Ja: 11 }))
  cloud.online = true
  await a.sync(); await b.sync(); await a.sync()
  const expected = { T: 1, H: -12, F: 10, Ja: 11 }
  await vi.waitFor(() => { expect(a.item<TrainingSet>('sets s')!.cases).toEqual(expected); expect(b.item<TrainingSet>('sets s')!.cases).toEqual(expected) })
  await vi.waitFor(async () => { await a.sync(); await b.sync(); expect(await a.local.pendingCount() + await b.local.pendingCount()).toBe(0) })
})

it('doesn’t send twice when the answer was lost', async () => {
  const [a] = await devices(1)
  await a.solve('x', 1000)
  cloud.loseNextAnswer = true
  await a.sync()
  expect(a.statuses.at(-1)).toBe('waiting')
  await a.sync()
  expect(await a.local.pendingCount()).toBe(0)
  expect(cloud.records.size).toBe(1)
})

it('stops when another device has a newer version', async () => {
  const [a] = await devices(1)
  cloud.records.set('sessions:q', { id: 'sessions:q', kind: 'sessions', data: '{}', editedAt: 1, deleted: false, schemaVersion: 99, updatedAt: 5 })
  await a.sync()
  expect(a.statuses.at(-1)).toBe('updateNeeded')
  expect(await a.local.loadAll()).toEqual([])
})

it('waits for a pause before it sends', async () => {
  const [a] = await devices(1)
  await a.sync()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  await a.solve('x', 1000); a.changed(); a.changed()
  await vi.advanceTimersByTimeAsync(3000)
  expect(cloud.records.size).toBe(0)
  await vi.advanceTimersByTimeAsync(3000)
  vi.useRealTimers()
  await vi.waitFor(() => expect(cloud.records.size).toBe(1))
})

it('brings 50,000 solves to a new device', async () => {
  const [a, b] = await devices(2), book = new Book('z')
  const scr = "R2 U F2 D' B2 L2 U' R2 F2 D L' B U2 F' R D2 L U' B2 R"
  const changes = book.write(Array.from({ length: 50_000 }, (_, i): Solve => ({ id: `n${i}`, s: '333', at: i, ms: 10000 + (i % 5000), p: '', scr, t: i })))
  expect(changes).toHaveLength(200)
  await a.keep(...changes); await a.sync(); await b.sync()
  expect(b.solves).toHaveLength(50_000)
  await b.reopen()
  expect(b.solves).toHaveLength(50_000)
  // One more solve sends one small block, not all of it.
  const before = structuredClone([...cloud.records.values()].map(({ updatedAt }) => updatedAt))
  await b.solve('new', 9999, 60_000); await b.sync()
  expect([...cloud.records.values()].filter(({ updatedAt }) => !before.includes(updatedAt))).toHaveLength(1)
}, 30_000)

it('moves solves to another session on every device, also those another device made', async () => {
  const [a, b] = await devices(2)
  await a.solve('x', 1000); await a.sync(); await b.sync()
  await b.solve('y', 2000); await b.sync(); await a.sync()
  for (const id of ['x', 'y']) await b.edit(id, { s: '333:else' })
  await b.sync(); await a.sync()
  for (const one of [a, b]) { await one.reopen(); expect(one.times()).toEqual([]); expect(one.timesIn('333:else')).toEqual(['1000', '2000']) }
})

it('moves 26,500 solves another device made into a session with 20,000', async () => {
  const [a, b] = await devices(2), book = new Book('z'), scr = "R2 U F2 D' B2 L2 U' R2 F2 D L' B U2 F' R D2 L U' B2 R"
  const solves = Array.from({ length: 46_500 }, (_, i): Solve => ({ id: `n${i}`, s: i < 26_500 ? '333:old' : '333', at: i, ms: 10000 + i, p: '', scr, t: i }))
  await a.keep(...book.write(solves)); await a.sync(); await b.sync()
  const start = Date.now()
  await b.keep(...b.move('333:old', '333'))
  expect(Date.now() - start).toBeLessThan(3000)
  await b.sync(); await a.sync(); await a.reopen()
  expect([a.solves.length, a.timesIn('333:old').length]).toEqual([46_500, 0])
  expect(Math.max(...[...cloud.records.values()].map((one) => JSON.stringify(one).length))).toBeLessThan(500_000)
}, 30_000)

it('keeps what came in before a download stopped, and goes on from there', async () => {
  const [a, b] = await devices(2)
  // Sent in three goes, well apart.
  for (let k = 0; k < 3; k++) { await a.keep(...Array.from({ length: 20 }, (_, i): Change => ({ kind: 'cases', id: `c${k * 20 + i}`, item: { id: `c${k * 20 + i}`, state: 1 } as never }))); await a.sync(); cloud.clock += 120_000 }
  cloud.partsLeft = 4
  await b.sync()
  expect(b.statuses.at(-1)).toBe('waiting')
  expect(b.item('cases c39')).toBeTruthy()
  expect(b.item('cases c59')).toBeFalsy()
  cloud.sent = 0
  await b.sync()
  expect(b.statuses.at(-1)).toBe('synced')
  expect(b.item('cases c59')).toBeTruthy()
  expect(cloud.sent).toBeLessThan(60)
})

const named = (name: string): Change => ({ kind: 'sessions', id: '333:q', item: { id: '333:q', event: '333', name, order: 1 } })
const nameOn = (one: { item: <T>(key: string) => T | undefined }) => one.item<Session>('sessions 333:q')?.name

// The second: the account got so much since that the device no longer hears about its own edit.
it.each([0, 120_000])('sends an edit made after the clock went an hour ahead and back (%i ms later)', async (later) => {
  const [a, b] = await devices(2)
  await a.solve('w', 500); await a.keep(named('one')); await a.sync()
  a.skew = 36e5
  await a.solve('x', 1000); await a.keep(named('ahead')); await a.sync()
  cloud.clock += later
  await b.solve('y', 1500); await b.sync()
  a.skew = 0
  await a.restart(); await a.sync(); await a.restart()
  await a.solve('z', 2000); await a.keep(named('last')); await a.sync()
  expect(a.statuses.at(-1)).toBe('synced')
  expect(await a.local.pendingCount()).toBe(0)
  await b.restart(); await b.sync()
  for (const one of [a, b]) { await one.reopen(); expect(one.times()).toEqual(['1000', '1500', '2000', '500']); expect(nameOn(one)).toBe('last') }
})

it('sends an edit that version 1.0.0 brought back to before what it was made on', async () => {
  const [a, b] = await devices(2)
  await a.solve('w', 500); await a.sync()
  a.skew = 36e5
  await a.solve('x', 1000); await a.sync()
  a.skew = 0
  await a.solve('y', 2000); await a.local.correctFuture(Date.now() - 2 * 864e5)
  await a.restart(); await a.sync(); await b.sync()
  for (const one of [a, b]) { await one.reopen(); expect(one.times()).toEqual(['1000', '2000', '500']) }
})

it('does not get stuck on an edit from before the clock was put right', async () => {
  const [a, b] = await devices(2)
  await a.keep(named('one')); await b.solve('x', 1000); await a.sync(); await b.sync(); await a.restart()
  a.skew = 36e5; b.skew = 18e5
  await a.keep(named('from a')); await b.keep(named('from b')); await b.sync()
  cloud.clock += 120_000
  b.skew = 0
  await b.solve('y', 1500); await b.sync()
  await a.sync()
  expect(a.statuses.at(-1)).toBe('synced')
  expect(await a.local.pendingCount()).toBe(0)
  await b.restart(); await b.sync()
  for (const one of [a, b]) { await one.reopen(); expect(nameOn(one)).toBe('from b') }
})

// Mistakes here only show now and then, so it runs more than once.
it.each(Array.from({ length: 20 }, (_, i) => i + 1))('ends up the same on three devices, whatever they do, round %i', async () => {
  const all = await devices(3), own = ['', '', '']
  const mine = (at: number, name: string): Change => ({ kind: 'sessions', id: `333:own${at}`, item: { id: `333:own${at}`, event: '333', name, order: at } })
  let n = 0
  for (let round = 0; round < 12; round++) {
    for (const [at, one] of all.entries()) {
      // Clocks are changed, and sometimes put right.
      if (Math.random() < 0.25) one.skew = Math.random() < 0.5 ? 0 : Math.floor(Math.random() * 36e5)
      if (Math.random() < 0.5) cloud.clock += 120_000
      for (let i = 0; i < 3; i++) {
        const some = one.solves[Math.floor(Math.random() * one.solves.length)], act = Math.random()
        if (!some || act < 0.5) await one.solve(`s${n++}`, 1000 + n)
        else if (act < 0.7) await one.edit(some.id, { p: '+2' })
        else if (act < 0.85) await one.edit(some.id, { note: `n${n++}` })
        else await one.edit(some.id, { gone: true })
      }
      if (Math.random() < 0.5) await one.keep(named(`r${round}${at}`))
      // Nobody else changes this one, so its last name has to stay.
      if (Math.random() < 0.5) await one.keep(mine(at, own[at] = `own ${round}`))
      cloud.loseNextAnswer = Math.random() < 0.2
      cloud.online = Math.random() < 0.7
      if (Math.random() < 0.3) await one.restart()
      await one.sync()
      cloud.online = true
    }
  }
  cloud.loseNextAnswer = false
  await vi.waitFor(async () => { for (const one of all) { await one.restart(); await one.sync() } expect(all[1].times()).toEqual(all[0].times()); expect(all[2].times()).toEqual(all[0].times()) })
  expect(all.flatMap((one) => one.solves).length).toBeGreaterThan(15)
  const [name, times] = [nameOn(all[0]), all[0].times()]
  for (const one of all) {
    expect(one.statuses.at(-1)).toBe('synced')
    expect(await one.local.pendingCount()).toBe(0)
    await one.reopen()
    expect(one.times()).toEqual(times)
    expect(nameOn(one)).toBe(name)
    for (const [at, last] of own.entries()) expect(one.item<Session>(`sessions 333:own${at}`)?.name ?? '').toBe(last)
  }
})
