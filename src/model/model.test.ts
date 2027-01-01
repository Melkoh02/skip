import { expect, it, describe } from 'vitest'
import { averageOf, averageText, clip, rounded, solveText, target, Timeline, worth } from './averages'
import { Book } from './book'
import { readFile, toCopy, toCsTimer } from './files'
import type { Change, Solve } from './types'

const solve = (ms: number, more: Partial<Solve> = {}): Solve => ({ id: `s${ms}-${more.at ?? 0}`, s: '333', at: 1000, ms, p: '', scr: '', t: 1, ...more })
const line = (...ms: number[]) => new Timeline(ms.map((value, i) => solve(value, { id: String(i), at: i })))

describe('times', () => {
  it('cuts singles and rounds averages', () => {
    expect(clip(12349)).toBe('12.34')
    expect(clip(59999)).toBe('59.99')
    expect(clip(61005)).toBe('1:01.00')
    expect(clip(3723450)).toBe('1:02:03.45')
    expect(clip(Infinity)).toBe('DNF')
    expect(rounded(12345)).toBe('12.35')
    expect(rounded(59999)).toBe('1:00.00')
    expect(rounded(null)).toBe('–')
  })
  it('writes them as text to copy', () => {
    expect(solveText(solve(12345, { scr: "R U\nF2", p: '+2', note: 'oops' }))).toBe('14.34+   R U F2\noops')
    const five = [10000, 11000, 12000, 13000, 20000].map((ms, i) => solve(ms, { id: String(i), scr: 'R' }))
    expect(averageText(5, 12000, five)).toBe('ao5: 12.00\n\n1. (10.00)   R\n2. 11.00   R\n3. 12.00   R\n4. 13.00   R\n5. (20.00)   R')
    expect(averageText(3, 11000, five.slice(0, 3))).toBe('mo3: 11.00\n\n1. 10.00   R\n2. 11.00   R\n3. 12.00   R')
  })
  it('drops the best and worst', () => {
    expect(line(10000, 11000, 12000, 13000, 20000).at(5)).toBe(12000)
    expect(line(1000, 2000, 3000).at(3)).toBe(2000)
    expect(line(1000, 2000).at(3)).toBeNull()
    // ao100 drops five at each end.
    const hundred = Array.from({ length: 100 }, (_, i) => (i + 1) * 100)
    expect(line(...hundred).at(100)).toBe(averageOf(hundred.slice(5, 95).concat([0, 0, 0, 0, 0], [1e9, 1e9, 1e9, 1e9, 1e9])))
  })
  it('takes one DNF, not two', () => {
    const some = line(10000, 11000, 12000, 13000, 14000)
    some.solves[0] = { ...some.solves[0], p: 'dnf' }; some.changedFrom(0)
    expect(some.at(5)).toBeCloseTo(13000)
    some.solves[1] = { ...some.solves[1], p: 'dnf' }; some.changedFrom(1)
    expect(some.at(5)).toBe(Infinity)
    expect(some.best(5)).toBeNull()
  })
  it('agrees with working out every average on its own, also after changes', () => {
    const some = line(...Array.from({ length: 400 }, () => Math.round(8000 + Math.random() * 9000)))
    const check = () => {
      for (const size of [3, 5, 12, 50, 100]) {
        let best = Infinity
        for (let i = 0; i < some.solves.length; i++) {
          const values = some.solves.slice(Math.max(0, i - size + 1), i + 1).map(worth)
          const expected = values.length < size ? null : averageOf(values)
          if (expected === null) expect(some.at(size, i)).toBeNull()
          else if (Number.isFinite(expected)) expect(some.at(size, i)).toBeCloseTo(expected, 4)
          else expect(some.at(size, i)).toBe(Infinity)
          if (expected !== null) best = Math.min(best, expected)
        }
        expect(some.best(size)!.value).toBeCloseTo(best, 4)
      }
    }
    check()
    some.solves[200] = { ...some.solves[200], p: '+2' }; some.changedFrom(200)
    some.solves[201] = { ...some.solves[201], p: 'dnf' }; some.changedFrom(201)
    some.solves.push(solve(5000, { id: 'new', at: 999 }))
    check()
    some.solves.splice(50, 1); some.changedFrom(50)
    check()
  })
  it('says what the next one has to be', () => {
    const some = line(15000, 15000, 15000, 15000, 15000, 15000, 14000, 14500, 15500, 14800)
    const text = target(some), ms = Number(text.split(' ')[0]) * 1000, before = some.best(5)!.value
    expect(text).toContain('beats your best ao5')
    some.solves.push(solve(ms, { id: 'next' }))
    expect(some.at(5)).toBeLessThan(before)
    some.solves.pop(); some.changedFrom(10)
    some.solves.push(solve(ms + 20, { id: 'next' }))
    expect(some.at(5)).toBeGreaterThanOrEqual(before - 1)
  })
})

describe('the book', () => {
  const sent = (from: Book, to: Book, changes: Change[]) => { void from; to.read(structuredClone(changes)) }
  it('fills blocks of 250 and finds everything again', () => {
    const a = new Book('a'), stored = new Map<string, Change>()
    for (let i = 0; i < 600; i++) for (const change of a.write([solve(i, { id: `n${i}`, at: i })])) stored.set(change.id, change)
    expect([...stored.values()].map((one) => one.kind === 'blocks' && one.item!.solves.length)).toEqual([250, 250, 100])
    const again = new Book('a')
    again.read([...stored.values()].reverse())
    expect(again.line('333').solves.map(({ ms }) => ms)).toEqual(Array.from({ length: 600 }, (_, i) => i))
    // It goes on in the block that isn't full.
    expect(again.write([solve(1, { id: 'more', at: 9999 })])[0].id).toBe([...stored.keys()][2])
  })
  it('never writes in another device’s block', () => {
    const a = new Book('a'), b = new Book('b'), one = solve(1000, { id: 'x' })
    sent(a, b, a.write([one]))
    const changes = b.write([{ ...one, p: '+2', t: 5 }])
    expect(changes.map(({ kind }) => kind)).toEqual(['edits'])
    sent(b, a, changes)
    expect(a.get('x')!.p).toBe('+2')
  })
  it.each([[5, 6, '+2'], [6, 5, 'dnf']])('the later of two changes wins (%i, %i)', (first, second, wins) => {
    const a = new Book('a'), b = new Book('b'), one = solve(1000, { id: 'x' })
    sent(a, b, a.write([one]))
    const mine = a.write([{ ...one, p: 'dnf', t: first }]), theirs = b.write([{ ...one, p: '+2', t: second }])
    sent(a, b, mine); sent(b, a, theirs)
    expect([a.get('x')!.p, b.get('x')!.p]).toEqual([wins, wins])
  })
  it('keeps big scrambles under what one record can hold', () => {
    const a = new Book('a')
    let changes: Change[] = []
    for (let i = 0; i < 250; i++) changes = a.write([solve(i, { id: `n${i}`, at: i, scr: 'R'.repeat(2000) })])
    expect(JSON.stringify(changes[0].item).length).toBeLessThan(300_000)
  })
  it('puts solves from an older day where they belong', () => {
    const a = new Book('a')
    a.write([solve(3, { id: '3', at: 3000 }), solve(4, { id: '4', at: 4000 })])
    a.write([solve(1, { id: '1', at: 1000 }), solve(5, { id: '5', at: 5000 })])
    expect(a.line('333').solves.map(({ ms }) => ms)).toEqual([1, 3, 4, 5])
    a.write([{ ...solve(3, { id: '3', at: 3000 }), gone: true, t: 9 }])
    expect(a.line('333').solves.map(({ ms }) => ms)).toEqual([1, 4, 5])
  })
  it('stays quick with 100,000 solves', () => {
    const a = new Book('a')
    a.write(Array.from({ length: 100_000 }, (_, i) => solve(8000 + (i * 7919) % 9000, { id: `n${i}`, at: i })))
    const now = a.line('333')
    for (const size of [1, 5, 12, 100, 1000]) now.best(size)
    const start = performance.now()
    for (let i = 0; i < 20; i++) { a.write([solve(9000, { id: `later${i}`, at: 200_000 + i })]); for (const size of [1, 3, 5, 12, 50, 100, 1000]) { now.at(size); now.best(size) } }
    expect((performance.now() - start) / 20).toBeLessThan(25)
  })
})

describe('files', () => {
  const here = { sessions: [], solves: [] as Solve[], hasItem: () => false }
  const file = JSON.stringify({
    session1: [[[0, 12340], "R U R' ", '', 1700000000], [[2000, 9870], 'F', 'lucky', 1700000060], [[-1, 15000], 'B', '', 1700000120]],
    session2: [[[0, 4000], 'R2 U', '', 1700000200]], session3: [],
    properties: { sessionData: JSON.stringify({ 1: { name: 1, opt: {}, rank: 2 }, 2: { name: 'Pocket', opt: { scrType: '222so' }, rank: 1 }, 3: { name: 3, opt: {} } }) },
  })
  it('reads csTimer', () => {
    const { from, groups } = readFile(file, here)
    expect(from).toBe('csTimer')
    expect(groups.map(({ name, session, solves }) => [name, session.split(':')[0], solves.length])).toEqual([['Pocket', '222', 1], ['csTimer 1', '333', 3]])
    expect(groups[1].solves).toMatchObject([{ ms: 12340, p: '', scr: "R U R'" }, { ms: 9870, p: '+2', note: 'lucky' }, { p: 'dnf', at: 1700000120000 }])
  })
  it('skips what is here, also when it came from the same file', () => {
    const first = readFile(file, here).groups.flatMap(({ solves }) => solves)
    expect(new Set(first.map(({ id }) => id)).size).toBe(4)
    expect(readFile(file, { ...here, solves: first }).groups.map((group) => [group.solves.length, group.here])).toEqual([[0, 1], [0, 3]])
  })
  it('reads what SolveArena keeps', () => {
    const at = 1767225600_123, row = (id: string, more: object) => ({ id, time: 12340, penalty: 'none', scramble: "R U R'", event: '333', date: at, crossColor: 'w', ...more })
    const text = JSON.stringify([row('b', { date: at + 9000, penalty: '+2', crossColor: 'y', online: true }), row('a', {}), row('c', { event: '222', penalty: 'DNF', scramble: 'Error generating scramble' }), row('d', { event: 'magic' }), row('e', { time: null }), null])
    const { from, groups } = readFile(text, { ...here, sessions: [], solves: [] })
    expect(from).toBe('SolveArena')
    expect(groups.map(({ session, name, isNew }) => [session, name, isNew])).toEqual([['333:solvearena', 'SolveArena', true], ['222:solvearena', 'SolveArena', true]])
    expect(groups[0].solves.map(({ at, ms, p, scr, cross }) => [at, ms, p, scr, cross])).toEqual([[at, 12340, '', "R U R'", 'w'], [at + 9000, 12340, '+2', "R U R'", 'y']])
    expect(groups[1].solves[0]).toMatchObject({ p: 'dnf', scr: '' })
    expect(groups[1].solves[0].cross).toBeUndefined()
    // The same file again adds nothing.
    const again = readFile(text, { ...here, sessions: [], solves: groups.flatMap(({ solves }) => solves) })
    expect(again.groups.map(({ solves, here }) => [solves.length, here])).toEqual([[0, 2], [0, 1]])
  })
  it('goes to csTimer and back', () => {
    const { groups } = readFile(file, here)
    const back = readFile(toCsTimer(groups.map(({ session, name, solves }) => ({ id: session, name, solves }))), here)
    expect(back.groups.map(({ solves }) => solves.map(({ ms, p, scr, at }) => [ms, p, scr, at]))).toEqual(groups.map(({ solves }) => solves.map(({ ms, p, scr, at }) => [ms, p, scr, at])))
  })
  it('restores its own copy', () => {
    const solves = [solve(1000, { id: 'a', note: 'x', cross: 'g' }), solve(2000, { id: 'b', c: 'PLL T', s: 'train:PLL' })]
    const items: Change[] = [{ kind: 'sets', id: 'q', item: { id: 'q', name: 'Mine', set: 'PLL', cases: { T: 5 }, order: 1 } }]
    const found = readFile(toCopy({ solves, items }, '2027-01-01'), here)
    expect(found.groups.flatMap((group) => group.solves)).toEqual(solves)
    expect(found.items).toEqual(items)
  })
  it('says no to anything else', () => {
    for (const text of ['hello', '{}', '[]', 'null', '{"app":"step"}']) expect(() => readFile(text, here)).toThrow('isn’t from csTimer, SolveArena or Skip')
    expect(() => readFile('{"app":"skip","format":9}', here)).toThrow('newer')
  })
})
