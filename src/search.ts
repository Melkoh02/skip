/* The bar: everything Skip can do or answer, and finding it from what someone types. */
import { addSolve, go, mark, remove, setEvent, setOption, setSession, startCheck, step, train, undo, takeScramble } from './actions'
import { algOf } from './cases'
import { copyAverage, copyLast, copyScramble } from './copy'
import { CASES } from './cube/cases'
import { moves, solvesCase } from './cube/cube'
import { canStayOnTop, stayOnTop } from './host'
import { clip, rounded, shown } from './model/averages'
import { arranged } from './model/find'
import { get, line, lineId, notify, open, pickOf, sessionsOf, set } from './store'
import { EVENTS } from './model/events'
import { ALL_PARTS, flipBare, flipPart, PARTS } from './parts'
import { passBy } from './scramble/queue'
import { pickFile, saveCopy } from './transfer'
import type { Icon } from './ui/pieces'

export type Hit = { name: string; /** More under the name. */ more?: string; words?: string; icon?: Icon; /** A case, which Tab drills. */ key?: string; answer?: string; keys?: string; up?: number; go: () => void }

const plain = (text: string) => text.toLowerCase().replace(/×/g, 'x').replace(/[’'`\-–]/g, '').trim()
/** Whether one slip makes them the same. */
export function near(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1 || a.length < 4) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
}
/** `1234` and `12.34` are 12.34, `1:02.3` is a minute and a bit. */
export function readTime(text: string): number | null {
  const m = /^(?:(\d+):)?(\d{1,7})(?:[.,](\d{1,3}))?$/.exec(text.trim())
  if (!m || (!m[3] && !m[1] && m[2].length < 3)) return null
  if (m[1]) return ((+m[1]) * 60 + +`${m[2]}.${m[3] ?? 0}`) * 1000
  if (m[3]) return Math.round(+`${m[2]}.${m[3]}` * 1000)
  return (+m[2].slice(0, -6) * 3600 + +m[2].slice(-6, -4) * 60 + +m[2].slice(-4, -2) + +m[2].slice(-2) / 100) * 1000
}
const isMoves = (list: string[]) => list.length > 2 && list.every((move) => /^\d*[RLUDFBMESxyzrludfb]w?2?'?$/.test(move))

function everything(): Hit[] {
  const s = get(), now = line(), { options } = s, best = now.best(1)
  const flip = (name: string, words: string, on: boolean, turn: () => void): Hit => ({ name, words, icon: 'gear', more: 'Setting', answer: on ? 'On' : 'Off', go: () => { turn(); notify(`${name} ${on ? 'off' : 'on'}`) } })
  return [
    ...CASES.map((one): Hit => ({ name: one.name, words: `${one.id} ${one.set} ${one.set}${one.id} ${one.short} ${one.also} ${one.set === 'PLL' ? `${one.id}perm perm` : 'case'}`, more: algOf(one, s), key: one.key, go: () => open({ kind: 'case', key: one.key }) })),
    ...EVENTS.map(({ id, name, also }): Hit => ({ name, words: `${id} ${/^\d+$/.test(id) ? `${id[0]}x${id[0]}x${id[0]}` : ''} ${also}`, icon: 'timer', more: 'Event', up: 1, go: () => setEvent(id) })),
    ...sessionsOf(s.event, s).filter(({ id }) => id !== s.session).map((one): Hit => ({ name: one.name, words: 'session', icon: 'timer', more: 'Session', answer: String(one.count), go: () => setSession(one.id) })),
    ...s.sets.map((one): Hit => { const pick = pickOf(one); return { name: one.name, words: `train drill set ${one.set}`, icon: 'algs', more: `Train ${pick.ids.length} ${one.set}s`, go: () => train(pick) } }),
    ...[3, 5, 12, 50, 100, 1000].map((size): Hit => ({ name: size === 3 ? 'mo3' : `ao${size}`, words: `average ${size === 3 ? 'mean' : `avg${size}`}`, icon: 'times', up: 1, answer: rounded(now.at(size)), more: `Best ${rounded(now.best(size)?.value)}`, go: () => showAverage(size) })),
    { name: 'Best single', words: 'pb personal best record', icon: 'times', up: 1, answer: best ? clip(best.value) : '–', more: 'This session', go: () => { if (best) open({ kind: 'solve', id: now.solves[best.end].id }) } },
    flip('Inspection', '15 seconds', options.inspect !== 'off', () => setOption('inspect', options.inspect === 'off' ? 'on' : 'off')),
    flip('Cross colour', 'keys colors neutral cn white yellow', options.cross, () => setOption('cross', !options.cross)),
    flip('Start with the mouse', 'click trigger', options.mouse, () => setOption('mouse', !options.mouse)),
    ...ALL_PARTS.map((part) => flip(PARTS[part], `show hide screen ${part === 'net' ? 'image draw net' : part === 'list' ? 'history' : part === 'after' ? 'penalty buttons' : ''}`, !s.hide.includes(part), () => flipPart(part))),
    { name: 'Hide everything', words: 'only timer focus zen ui interface bare', icon: 'eye', more: 'All but the scramble and the time', keys: '\\', go: flipBare },
    { name: 'Copy the scramble', words: 'clipboard', icon: 'copy', go: copyScramble }, { name: 'Copy the last time', words: 'clipboard single solve', icon: 'copy', go: copyLast },
    ...[3, 5, 12, 100].map((size): Hit => ({ name: `Copy ${size === 3 ? 'mo3' : `ao${size}`}`, words: 'clipboard average', icon: 'copy', answer: rounded(now.at(size)), go: () => copyAverage(size) })),
    { name: 'Speed check', words: 'calibrate attack time algorithms', icon: 'bolt', more: 'Find the cases that cost you most', go: () => startCheck() },
    { name: 'Times', words: 'statistics stats graph history', icon: 'times', keys: 'T', go: () => go('times') }, { name: 'Algorithms', words: 'algs cases', icon: 'algs', keys: 'A', go: () => go('algs') },
    { name: 'Skip this scramble', words: 'next scramble new', icon: 'next', keys: '→', go: () => { go('timer'); step(1) } },
    { name: 'Undo', words: '', icon: 'again', keys: 'Ctrl Z', go: undo }, { name: 'Delete the last solve', words: 'remove', icon: 'bin', keys: '⌫', go: () => remove() },
    { name: 'Settings', words: 'options preferences hold', icon: 'gear', keys: 'S', go: () => open({ kind: 'settings' }) }, { name: 'Shortcuts', words: 'keys keyboard help', icon: 'keys', keys: '?', go: () => open({ kind: 'keys' }) },
    { name: 'Account', words: 'sign in sync devices login', icon: 'you', go: () => open({ kind: 'you' }) },
    { name: 'Bring in your solves', words: 'import cstimer solvearena restore open backup', icon: 'file', go: pickFile }, { name: 'Save a copy of everything', words: 'export backup', icon: 'file', go: saveCopy },
    ...(canStayOnTop ? [{ name: 'Keep on top', words: 'small window float pip picture', icon: 'pin', more: 'A small timer over your video', go: () => void stayOnTop() } satisfies Hit] : []),
  ]
}
export function showAverage(size: number, end = line().solves.length - 1) {
  if (end + 1 < size || end < 0) return notify(`That needs ${size} solves`)
  open({ kind: 'average', size, end })
}

/** What to offer before anything is typed: what fits the moment. */
function suggestions(): Hit[] {
  const s = get(), all = everything(), by = (name: string) => all.find((hit) => hit.name === name), last = line().solves.at(-1)
  const set = s.sets.find((one) => one.id === s.training?.id) ?? s.sets[0]
  return [
    last && { name: last.p === '+2' ? 'Take the +2 off' : 'Make the last solve +2', icon: 'timer' as const, answer: shown(last), keys: '2', go: () => mark('+2', last) },
    set && by(set.name), last && by('ao100'), by(s.event === '333' ? '4×4' : '3×3'), by('Speed check'), !s.options.cross && by('Cross colour'), !last && by('Bring in your solves'),
  ].filter((hit) => !!hit)
}

/** Solves of this session that fit: the newest few, and a way to the rest. */
function solvesLike(text: string): Hit[] {
  // One letter fits too much.
  const { solves } = line(), places = /^\D$/.test(text) ? null : arranged(solves, text, 'new')
  if (!places?.length) return []
  const day = (at: number) => new Date(at).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' })
  const some = places.slice(0, 3).map((at): Hit => { const solve = solves[at]; return { name: `Solve ${(at + 1).toLocaleString('en')}`, icon: 'timer', more: [day(solve.at), solve.note].filter(Boolean).join(' · '), answer: shown(solve), go: () => open({ kind: 'solve', id: solve.id }) } })
  if (places.length > 3) some.push({ name: `See all ${places.length.toLocaleString('en')} solves like this`, icon: 'times', more: 'On the Times page', go: () => { go('times'); set({ find: { line: lineId(), text } }) } })
  return some
}

export function search(raw: string): Hit[] {
  const query = plain(raw)
  if (!query) return suggestions()
  const out: Hit[] = [], last = line().solves.at(-1), text = raw.trim()
  const ms = EVENTS.some(({ id }) => id === text) ? null : readTime(text)
  if (ms) out.push({ name: `Add ${clip(ms)}`, icon: 'plus', more: 'To this session', go: () => { const from = get().scramble; go('timer'); addSolve(ms, '', from); passBy() } })
  const penalty = { '+2': '+2', dnf: 'dnf', ok: '' }[text.toLowerCase()] as '+2' | 'dnf' | '' | undefined
  if (penalty !== undefined && last) out.push({ name: penalty ? `Make it ${text.toUpperCase()}` : 'Make it OK', icon: 'timer', answer: shown(last), more: 'Your last solve', go: () => { if (last.p !== penalty) mark(penalty, last) } })
  const list = moves(raw), some = solvesLike(text)
  if (isMoves(list)) {
    const found = CASES.find((one) => one.set !== 'F2L' && solvesCase(one, raw)) ?? CASES.find((one) => solvesCase(one, raw))
    if (found) out.push({ name: found.name, more: 'These moves solve it', key: found.key, go: () => open({ kind: 'case', key: found.key, typed: text }) })
    out.push({ name: 'Use as the scramble', icon: 'next', more: text, go: () => takeScramble(list.join(' ')) })
    return [...out, ...some]
  }
  const words = query.split(/\s+/)
  const score = (hit: Hit) => {
    const name = plain(hit.name), have = [...name.split(' '), ...plain(hit.words ?? '').split(/\s+/)]
    let sum = (hit.up ?? 0) * 2
    if (name === query || have.includes(query.replace(/ /g, ''))) sum += 30; else if (name.startsWith(query)) sum += 14
    for (const word of words) {
      const points = have.includes(word) ? 10 : have.some((one) => one.startsWith(word)) ? 6 : word.length > 2 && have.some((one) => one.includes(word)) ? 3 : have.some((one) => near(word, one)) ? 2 : 0
      if (!points) return 0
      sum += points
    }
    return sum
  }
  return out.concat(everything().map((hit) => ({ hit, points: score(hit) })).filter(({ points }) => points).sort((a, b) => b.points - a.points).slice(0, 8).map(({ hit }) => hit), some)
}
