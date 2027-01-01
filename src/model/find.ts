/* Finds solves from what someone types: a time, a number, a day, a comment or part of a scramble. */
import { shown, worth } from './averages'
import { CROSS } from './events'
import type { Solve } from './types'

type Test = (solve: Solve, index: number) => boolean
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const monthOf = (word: string) => (word.length < 3 ? -1 : MONTHS.findIndex((name) => name.startsWith(word)))
const MOVE = /^\d*[rludfbmesxyz]w?2?'?$/i
const straight = (text: string) => text.replace(/[’‘`´]/g, "'")

function timeOf(text: string) {
  const m = /^(?:(\d+):)?(\d+)(?:[.,](\d{1,3}))?$/.exec(text)
  return m ? Math.round((+(m[1] ?? 0) * 60 + +`${m[2]}.${m[3] ?? 0}`) * 1000) : null
}
/** From the start of a day, month or year to the start of the next. */
function between(year: number, month?: number, day?: number): Test {
  const from = +new Date(year, month ?? 0, day ?? 1), to = +(day !== undefined ? new Date(year, month!, day + 1) : month !== undefined ? new Date(year, month + 1, 1) : new Date(year + 1, 0, 1))
  return ({ at }) => at >= from && at < to
}

function testOf(word: string, withMonth: boolean, now: Date): Test {
  const number = /^#([\d,]+)$/.exec(word)
  if (number) { const n = +number[1].replace(/,/g, ''); return (_, index) => index + 1 === n }
  const limit = /^([<>])=?(.+)$/.exec(word), ms = limit && timeOf(limit[2])
  if (limit && ms !== null) return limit[1] === '<' ? (solve) => worth(solve) < ms : (solve) => Number.isFinite(worth(solve)) && worth(solve) > ms
  if (word === '+2' || word === 'dnf') return ({ p }) => p === word
  if (word === 'today' || word === 'yesterday') return between(now.getFullYear(), now.getMonth(), now.getDate() - (word === 'today' ? 0 : 1))
  const date = /^(20\d\d)(?:-(\d\d?)(?:-(\d\d?))?)?$/.exec(word)
  if (date) return between(+date[1], date[2] ? +date[2] - 1 : undefined, date[3] ? +date[3] : undefined)
  if (withMonth && /^\d\d?$/.test(word)) return ({ at }) => new Date(at).getDate() === +word
  // `12` is every 12 second solve, and `12.3` everything from 12.30 to 12.39.
  if (/^(\d+:)?\d+([.,]\d*)?$/.test(word)) { const start = /[.,]/.test(word) ? word.replace(',', '.') : `${word}.`; return (solve) => shown(solve).startsWith(start) }
  const month = monthOf(word), colour = CROSS.find(({ name }) => name.toLowerCase() === word)?.key, move = MOVE.test(word) ? ` ${word.toUpperCase()} ` : ''
  return ({ note, scr, c, cross, at }) => !!note?.toLowerCase().includes(word) || (!!move && ` ${scr.toUpperCase()} `.includes(move)) || !!c?.toLowerCase().split(' ').includes(word) || (!!colour && cross === colour) || (month >= 0 && new Date(at).getMonth() === month)
}

/** Every word has to fit. Several moves have to follow each other in the scramble. */
export function finder(text: string, now = new Date()): Test | null {
  const words = straight(text).trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return null
  if (words.length > 1 && words.every((word) => MOVE.test(word))) { const moves = ` ${words.join(' ')} `; return ({ scr }) => ` ${scr.toLowerCase().replace(/\s+/g, ' ')} `.includes(moves) }
  const withMonth = words.some((word) => monthOf(word) >= 0), tests = words.map((word) => testOf(word, withMonth, now))
  return (solve, index) => tests.every((test) => test(solve, index))
}

export type Order = 'new' | 'old' | 'fast' | 'slow'
/** Places in the list, in the order to show them. Nothing when it is simply the newest first. */
export function arranged(solves: Solve[], text: string, order: Order): number[] | null {
  const test = finder(text)
  if (!test && order === 'new') return null
  const places: number[] = []
  for (let i = 0; i < solves.length; i++) if (!test || test(solves[i], i)) places.push(i)
  if (order === 'new') return places.reverse()
  if (order === 'old') return places
  const way = order === 'fast' ? 1 : -1
  // A DNF has no time, so it is last either way.
  const value = (i: number) => { const ms = worth(solves[i]); return Number.isFinite(ms) ? ms * way : Infinity }
  return places.sort((a, b) => { const x = value(a), y = value(b); return x === y ? b - a : x < y ? -1 : 1 })
}
