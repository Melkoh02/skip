/* Times and scrambles as text, to paste somewhere else. */
import { host } from './host'
import { averageText, solveText } from './model/averages'
import type { Solve } from './model/types'
import { book, get, line, notify } from './store'

export async function copy(text: string, done = 'Copied') {
  try {
    await host().navigator.clipboard.writeText(text)
    notify(done)
  } catch { notify('The browser didn’t allow copying') }
}
export const copySolve = (solve: Solve) => copy(solveText(solve), 'Time and scramble copied')
export function copyAverage(size: number, end = line().solves.length - 1) {
  const now = line()
  if (end + 1 < size) return notify(`That needs ${size} solves`)
  void copy(averageText(size, now.at(size, end), now.solves.slice(end - size + 1, end + 1)), `ao${size} copied`.replace('ao3', 'mo3'))
}
export function copyScramble() {
  const { scramble } = get()
  if (scramble) void copy(scramble.scr, 'Scramble copied')
}
export function copyLast() {
  const last = line().solves.at(-1)
  if (last) void copySolve(last); else notify('Nothing here yet')
}
/** What Ctrl C means when no text is selected: what the open sheet shows, or else the scramble. */
export function copyShown() {
  const sheet = get().sheets.at(-1)
  if (sheet?.kind === 'average') return copyAverage(sheet.size, sheet.end)
  const solve = sheet?.kind === 'solve' ? book().get(sheet.id) : undefined
  if (solve) void copySolve(solve); else if (!sheet && get().page === 'timer') copyScramble()
}
