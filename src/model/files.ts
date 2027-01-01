/* Reads files: csTimer's, SolveArena's, and Skip's own copies. Nothing is added until someone says so. */
import { cleanItem, cleanSolve } from './clean'
import { eventBy, eventOf, FIRST_NAME, isEvent } from './events'
import { KINDS, type Change, type Kind, type Session, type Solve } from './types'

export type Group = { session: string; name: string; /** Not a session yet. */ isNew: boolean; solves: Solve[]; /** How many of them are here already, and left out. */ here: number }
export type Incoming = { from: 'csTimer' | 'SolveArena' | 'Skip'; groups: Group[]; /** What else a Skip copy has that isn't here. */ items: Change[] }
/** The same solves, for a session that is there already. */
export const into = (group: Group, session: string): Group => (session === group.session ? group : { ...group, session, isNew: false, solves: group.solves.map((solve) => ({ ...solve, s: session })) })
/** What is here already. */
export type Here = { sessions: Session[]; solves: Solve[]; hasItem: (kind: Kind, id: string) => boolean }

const FORMAT = 1
/** What csTimer calls its scrambles. Anything else, such as its trainers, is 3×3. */
const TYPES: Record<string, string> = {
  333: '333', '333o': '333', '222so': '222', '222o': '222', 2223: '222', '444wca': '444', '444m': '444', 444: '444', '555wca': '555', 555: '555', '666wca': '666', '666si': '666', '777wca': '777', '777si': '777',
  '333oh': '333oh', '333ni': '333bf', '333fm': '333fm', r3ni: '333mbf', '444bld': '444bf', '555bld': '555bf', mgmp: 'minx', mgmc: 'minx', pyrso: 'pyram', pyro: 'pyram', pyrm: 'pyram', skbso: 'skewb', skbo: 'skewb', skb: 'skewb',
  sqrs: 'sq1', sq1h: 'sq1', sq1t: 'sq1', clkwca: 'clock', clkwcab: 'clock', clk: 'clock', clko: 'clock', ftoso: 'fto', fto: 'fto',
}
/** The same solve gets the same id on every device, so two imports of one file don't double it. */
function hash(text: string) {
  let a = 0x811c9dc5, b = 0x1b873593
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x85ebca6b) + i }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36)
}
/** csTimer keeps whole seconds, so this is all there is to recognise a solve by. */
const mark = (solve: Pick<Solve, 'at' | 'ms'>) => `${Math.floor(solve.at / 1000)}|${solve.ms}`

function fromCsTimer(raw: Record<string, unknown>, here: Here): Incoming {
  let about: Record<string, { name?: string | number; rank?: number; opt?: { scrType?: string } }> = {}
  const { properties } = raw as { properties?: { sessionData?: unknown; scrType?: string } }
  try { about = typeof properties?.sessionData === 'string' ? JSON.parse(properties.sessionData) : properties?.sessionData ?? {} } catch { /* Then the sessions have numbers. */ }
  const marks = new Set(here.solves.map(mark)), ids = new Set(here.solves.map(({ id }) => id)), groups: Group[] = [], taken = new Set<string>()
  const numbers = Object.keys(raw).filter((key) => /^session\d+$/.test(key)).map((key) => +key.slice(7)).sort((a, b) => (about[a]?.rank ?? a) - (about[b]?.rank ?? b))
  for (const number of numbers) {
    const rows = raw[`session${number}`]
    let list: unknown = rows
    // Older files have each session as text of its own.
    if (typeof rows === 'string') try { list = JSON.parse(rows) } catch { list = [] }
    if (!Array.isArray(list) || !list.length) continue
    const type = about[number]?.opt?.scrType ?? '333', event = TYPES[type] ?? (isEvent(type) ? type : '333')
    const name = String(about[number]?.name ?? number).slice(0, 40), title = /^\d+$/.test(name) ? `csTimer ${name}` : name
    const known = here.sessions.find((one) => one.event === event && one.name === title && !taken.has(one.id))
    let session = known?.id ?? `${event}:cs${hash(title)}`
    if (taken.has(session)) session = `${event}:cs${hash(`${title} ${number}`)}`
    taken.add(session)
    const group: Group = { session, name: title, isNew: !known, solves: [], here: 0 }
    let before = 1262304000_000 + number * 1e8
    list.forEach((row: unknown, i) => {
      if (!Array.isArray(row) || !Array.isArray(row[0])) return
      const [[penalty, ms], scr, note, seconds] = row as [[number, number], unknown, unknown, unknown]
      const at = typeof seconds === 'number' && seconds > 0 ? seconds * 1000 : before + 1000
      before = at
      const solve = cleanSolve({ id: `cs${hash(`${at}|${ms}|${scr}|${seconds ? '' : `${number}|${i}`}`)}`, s: session, at, ms, p: penalty === -1 ? 'dnf' : penalty > 0 ? '+2' : '', scr: typeof scr === 'string' ? scr.trim() : '', note, t: at })
      if (!solve) return
      if (marks.has(mark(solve)) || ids.has(solve.id)) return void group.here++
      ids.add(solve.id)
      group.solves.push(solve)
    })
    if (group.solves.length || group.here) groups.push(group)
  }
  if (!groups.length) throw new Error('There are no solves in that file.')
  return { from: 'csTimer', groups, items: [] }
}

/** SolveArena has no sessions and no file of everything: this is the list it keeps in the browser. */
function fromSolveArena(rows: Record<string, unknown>[], here: Here): Incoming {
  const marks = new Set(here.solves.map(mark)), ids = new Set(here.solves.map(({ id }) => id)), groups = new Map<string, Group>()
  for (const { id, time, penalty, scramble, event, date, crossColor } of rows) {
    if (typeof event !== 'string' || !isEvent(event)) continue
    const known = here.sessions.find((one) => one.event === event && one.name === 'SolveArena'), session = known?.id ?? `${event}:solvearena`
    const scr = typeof scramble === 'string' && !scramble.startsWith('Error') ? scramble.trim() : ''
    const solve = cleanSolve({ id: `sa${hash(`${id}|${date}|${time}`)}`, s: session, at: date, ms: time, p: penalty === 'DNF' ? 'dnf' : penalty === '+2' ? '+2' : '', scr, t: date, ...(event.startsWith('333') && { cross: crossColor }) })
    if (!solve) continue
    let group = groups.get(session)
    if (!group) groups.set(session, group = { session, name: 'SolveArena', isNew: !known, solves: [], here: 0 })
    if (marks.has(mark(solve)) || ids.has(solve.id)) { group.here++; continue }
    ids.add(solve.id)
    group.solves.push(solve)
  }
  if (!groups.size) throw new Error('There are no solves in that file.')
  for (const { solves } of groups.values()) solves.sort((a, b) => a.at - b.at)
  return { from: 'SolveArena', groups: [...groups.values()], items: [] }
}

function fromCopy(raw: Record<string, unknown>, here: Here): Incoming {
  if (typeof raw.format === 'number' && raw.format > FORMAT) throw new Error('That copy comes from a newer Skip. Reload this page and try again.')
  const ids = new Set(here.solves.map(({ id }) => id)), groups = new Map<string, Group>(), items: Change[] = []
  for (const kind of KINDS) {
    for (const row of Array.isArray(raw[kind]) ? raw[kind] : []) {
      const item = cleanItem(kind, row)
      if (item && !here.hasItem(kind, item.id)) items.push({ kind, id: item.id, item } as Change)
    }
  }
  const names = new Map([...here.sessions, ...items.flatMap((one) => (one.kind === 'sessions' && one.item ? [one.item] : []))].map(({ id, name }) => [id, name]))
  for (const row of Array.isArray(raw.solves) ? raw.solves : []) {
    const solve = cleanSolve(row)
    if (!solve || solve.gone) continue
    let group = groups.get(solve.s)
    if (!group) groups.set(solve.s, group = { session: solve.s, name: solve.s.startsWith('train:') ? 'Training' : names.get(solve.s) ?? FIRST_NAME, isNew: false, solves: [], here: 0 })
    if (ids.has(solve.id)) group.here++; else group.solves.push(solve)
  }
  if (!groups.size && !items.length) throw new Error('Everything in that copy is here already.')
  return { from: 'Skip', groups: [...groups.values()], items }
}

/** Says in plain words why, when it can't be read. */
export function readFile(text: string, here: Here): Incoming {
  let raw: Record<string, unknown>
  try { raw = JSON.parse(text) } catch { throw new Error('That file isn’t from csTimer, SolveArena or Skip.') }
  if (Array.isArray(raw) && raw.some((one) => one && typeof one === 'object' && 'time' in one && 'event' in one)) return fromSolveArena(raw.filter((one) => one && typeof one === 'object'), here)
  if (raw?.app === 'skip') return fromCopy(raw, here)
  if (raw && typeof raw === 'object' && Object.keys(raw).some((key) => /^session\d+$/.test(key))) return fromCsTimer(raw, here)
  throw new Error('That file isn’t from csTimer, SolveArena or Skip.')
}

export const eventNameOf = (session: string) => (session.startsWith('train:') ? 'Training' : eventBy(eventOf(session)).name)

export type Everything = { solves: Solve[]; items: Change[] }
export function toCopy({ solves, items }: Everything, saved: string) {
  const kinds = Object.fromEntries(KINDS.filter((kind) => kind !== 'blocks' && kind !== 'edits').map((kind) => [kind, items.filter((one) => one.kind === kind).map(({ item }) => item)]))
  return JSON.stringify({ app: 'skip', format: FORMAT, saved, ...kinds, solves })
}

const BACK: Record<string, string> = { 222: '222so', 444: '444wca', 555: '555wca', 666: '666wca', 777: '777wca', '333bf': '333ni', '333mbf': 'r3ni', '444bf': '444bld', '555bf': '555bld', minx: 'mgmp', pyram: 'pyrso', skewb: 'skbso', sq1: 'sqrs', clock: 'clkwca', fto: 'ftoso' }
/** A file csTimer can open. */
export function toCsTimer(sessions: { id: string; name: string; solves: Solve[] }[]) {
  const out: Record<string, unknown> = {}, about: Record<number, unknown> = {}
  sessions.forEach(({ id, name, solves }, i) => {
    const event = id.startsWith('train:') ? '333' : eventOf(id)
    out[`session${i + 1}`] = solves.map((solve) => [[solve.p === 'dnf' ? -1 : solve.p ? 2000 : 0, solve.ms], solve.scr, solve.note ?? '', Math.floor(solve.at / 1000)])
    about[i + 1] = { name, opt: { scrType: BACK[event] ?? event }, rank: i + 1 }
  })
  return JSON.stringify({ ...out, properties: { sessionData: JSON.stringify(about), sessionN: sessions.length } })
}
