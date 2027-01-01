/* The speed check: five times in a row, divided by five. */
import { addCheck, dropCheck, train } from '../actions'
import { costOf, speedOf } from '../cases'
import { isQuiet, quietFor } from '../clock'
import { caseBy } from '../cube/cases'
import { get, set } from '../store'

let started = 0
export const startedAt = () => started
const change = (more: Partial<NonNullable<ReturnType<typeof get>['check']>>) => { const { check } = get(); if (check) set({ check: { ...check, ...more } }) }

export function checkPress(time: number) {
  const { check } = get()
  if (!check || isQuiet(time)) return
  if (check.step === 'intro') change({ step: 'wait' })
  else if (check.step === 'wait') { started = time; change({ step: 'going' }) }
  else if (check.step === 'going') {
    const key = check.keys[check.at], ms = (time - started) / 5
    quietFor(time, 500)
    addCheck(key, ms)
    change({ got: [...check.got, { key, ms }] })
    onward()
  }
}
export function onward() {
  const check = get().check!, at = check.at + 1, done = at >= check.keys.length
  if (done && !ranked(check.keys).length) return set({ check: null })
  change({ at, step: done ? 'result' : 'wait' })
}
export function redo() {
  const check = get().check!, last = check.got.at(-1)!
  dropCheck(last.key)
  change({ got: check.got.slice(0, -1), at: check.keys.indexOf(last.key), step: 'wait' })
}
/** What costs most in real solves comes first. */
export const ranked = (keys: string[]) => keys.filter((key) => speedOf(key)).map((key) => ({ key, ms: speedOf(key)!, cost: costOf(key, speedOf(key)!) })).sort((a, b) => b.cost - a.cost)
export const endCheck = () => set({ check: null })
export function drill(keys: string[]) { const name = get().check!.set; endCheck(); train({ set: name, name: 'My slowest', ids: keys.map((key) => caseBy(key)!.id) }) }

export function checkKey(e: KeyboardEvent) {
  const { step } = get().check!
  if (e.key === 'Escape') return endCheck()
  if (e.key === ' ' || e.key === 'Enter') { if ((e.target as HTMLElement).closest?.('button') && step !== 'going' && step !== 'wait') return }
  else if (step !== 'going') return
  if (step === 'result') return
  e.preventDefault()
  if (!e.repeat) checkPress(e.timeStamp)
}
