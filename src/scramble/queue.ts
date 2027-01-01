/* Scrambles, made ahead so the next one is always there. Past ones stay, to go back to. */
import { caseBy } from '../cube/cases'
import { worth } from '../model/averages'
import { caseTimes } from '../cases'
import { fresh, get, lineId, set, useSkip, type Pick } from '../store'
import { scrambleFor, scrambleToCase } from './make'

type One = { scr: string; c?: string }
type Queue = { list: One[]; at: number }
const AHEAD = 3, KEPT = 50
const STORED = 'skip-scrambles'
const queues = new Map<string, Queue>()
try { for (const [id, list] of Object.entries(JSON.parse(localStorage.getItem(STORED) ?? '{}') as Record<string, string[]>)) queues.set(id, { list: list.map((scr) => ({ scr })), at: 0 }) } catch { /* They are made again. */ }
function remember() {
  const ready = [...queues].filter(([id]) => !id.startsWith('train')).map(([id, { list, at }]) => [id, list.slice(at, at + AHEAD + 1).filter(({ c }) => !c).map(({ scr }) => scr)])
  try { localStorage.setItem(STORED, JSON.stringify(Object.fromEntries(ready))) } catch { /* Same. */ }
}

const idNow = () => { const s = get(); return s.training ? 'train' : s.event }
function queue(id = idNow()) {
  let some = queues.get(id)
  if (!some) queues.set(id, some = { list: [], at: 0 })
  return some
}

/* Every case comes up once before any comes back. */
let bag: string[] = [], last = ''
function nextCase(pick: Pick, order: 'even' | 'weak') {
  bag = bag.filter((id) => pick.ids.includes(id))
  if (!bag.length) {
    const ids = [...pick.ids]
    if (order === 'weak') {
      const slow = (id: string) => { const times = caseTimes(`${pick.set} ${id}`).slice(-12).map(worth).filter(Number.isFinite); return times.length ? times.reduce((a, b) => a + b, 0) / times.length : Infinity }
      ids.push(...[...pick.ids].sort((a, b) => { const x = slow(a), y = slow(b); return x === y ? 0 : y - x }).slice(0, Math.ceil(pick.ids.length / 2)))
    }
    bag = ids.map((id): [number, string] => [Math.random(), id]).sort((a, b) => a[0] - b[0]).map(([, id]) => id)
    if (bag.length > 1 && bag.at(-1) === last) bag.unshift(bag.pop()!)
  }
  last = bag.pop()!
  return caseBy(`${pick.set} ${last}`)!
}

const show = () => { const { list, at } = queue(); if (get().scramble !== (list[at] ?? null)) set({ scramble: list[at] ?? null }) }

let making = false
/** Makes what is missing, one at a time, for what is on screen now. */
export async function fill() {
  show()
  if (making) return
  making = true
  try {
    for (;;) {
      const s = get(), id = idNow(), now = queue(id), pick = fresh(s.training)
      if (now.list.length > now.at + AHEAD || (s.training && !pick?.ids.length)) break
      let one: One
      if (pick) { const made = nextCase(pick, s.options.order); one = { scr: await scrambleToCase(made), c: made.key } }
      else one = { scr: await scrambleFor(id) }
      // What is trained may have changed in the meantime.
      if (one.c && !fresh(get().training)?.ids.includes(one.c.split(' ')[1])) continue
      if (queues.get(id) !== now) continue
      now.list.push(one)
      if (now.at > KEPT) { now.list.shift(); now.at-- }
      remember()
      show()
    }
  } catch (error) {
    console.error(error)
    set({ trouble: 'No scrambles yet: this needs the internet the first time.' })
    setTimeout(() => { set({ trouble: '' }); void fill() }, 8000)
  } finally { making = false }
}

export function step(by: number) {
  const now = queue()
  now.at = Math.max(0, Math.min(now.list.length, now.at + by))
  remember()
  set({ peek: false, result: null })
  void fill()
}
/** The scramble in use goes by, without touching the result on screen. */
export function passBy() {
  queue().at++
  remember()
  set({ peek: false })
  void fill()
}
/** Puts a scramble in front of the next one. */
export function insert(one: One) {
  const now = queue()
  now.list.splice(now.at, 0, one)
  remember()
  set({ peek: false, result: null })
  void fill()
}

/** Starts again when something else is trained, and leaves out cases that were taken out. */
export function startScrambles() {
  let was = lineId(), ids = fresh(get().training)?.ids.join()
  useSkip.subscribe((s, before) => {
    if (s.event === before.event && s.training === before.training && s.sets === before.sets && s.options.order === before.options.order) return
    const id = lineId(s), pick = fresh(s.training, s), now = pick?.ids.join()
    if (s.training !== before.training && (id !== was || !s.training?.id)) { queues.delete('train'); bag = [] }
    else if (pick && (now !== ids || s.options.order !== before.options.order)) {
      const some = queue('train'), waiting = some.list.slice(some.at + 1).flatMap(({ c }) => c?.split(' ')[1] ?? [])
      some.list = some.list.filter(({ c }, i) => i < some.at || (i === some.at && pick.ids.includes(c?.split(' ')[1] ?? '')))
      // Cases that were waiting still get their turn.
      // The one that was just put in comes soon, not after all the others.
      bag = [...bag, ...waiting].filter((one) => pick.ids.includes(one)).concat(pick.ids.filter((one) => !ids?.split(',').includes(one)))
      if (s.options.order !== before.options.order) bag = []
    }
    was = id
    ids = now
    void fill()
  })
  void fill()
}
