/* The timer itself: hold, let go, stop. Times come from the event, not from when it is handled. */
import { create } from 'zustand'
import { addSolve } from './actions'
import { host } from './host'
import { clip } from './model/averages'
import type { Penalty } from './model/types'
import { passBy } from './scramble/queue'
import { get, notify } from './store'

export type Phase = 'idle' | 'inspecting' | 'holding' | 'ready' | 'solving'
export const useClock = create<{ phase: Phase; /** The call during inspection. */ call: '' | '8' | '12'; /** Let go too early. */ early: boolean }>(() => ({ phase: 'idle', call: '', early: false }))
const phase = () => useClock.getState().phase
const to = (next: Phase) => useClock.setState({ phase: next, early: false })

/** Writes the time. The timer page puts the real thing here. */
export const face = { show: (_text: string, _word?: boolean) => {} }

let started = 0, inspectAt = 0, holding: ReturnType<typeof setTimeout> | undefined, frame = 0, penalty: Penalty = ''
/** The scramble this solve is for, even if something else is picked before it ends. */
let from: { scr: string; c?: string } | null = null
/** Right after a stop, a second press is a slip. */
let quietUntil = 0
export const isQuiet = (time: number) => time < quietUntil
export const quietFor = (time: number, ms: number) => { quietUntil = time + ms }

export function press(time: number) {
  const { inspect, hold } = get().options
  if (phase() === 'solving') return stop(time)
  if (phase() === 'inspecting' || (phase() === 'idle' && !isQuiet(time))) {
    if (inspect !== 'off' && phase() === 'idle') {
      inspectAt = time
      to('inspecting')
      return tick()
    }
    to('holding')
    // A scramble that was selected to copy it.
    host().getSelection()?.removeAllRanges()
    if (!inspectAt) face.show('0.00')
    if (!hold) return to('ready')
    holding = setTimeout(() => to('ready'), hold)
  }
}
export function release(time: number) {
  clearTimeout(holding)
  if (phase() === 'ready') {
    const waited = inspectAt ? time - inspectAt : 0
    penalty = waited >= 17_000 ? 'dnf' : waited >= 15_000 ? '+2' : ''
    inspectAt = 0
    started = time
    from = get().scramble
    useClock.setState({ call: '' })
    to('solving')
    stayAwake()
    tick()
  } else if (phase() === 'holding') {
    to(inspectAt ? 'inspecting' : 'idle')
    if (!inspectAt) useClock.setState({ early: true })
  }
}
/** Lets go without starting, such as for a swipe or when the window loses the keys. */
export function letGo() {
  clearTimeout(holding)
  if (phase() === 'holding' || phase() === 'ready') to(inspectAt ? 'inspecting' : 'idle')
}

export function stop(time: number, cross?: string) {
  const ms = Math.max(0, Math.round(time - started))
  quietFor(time, 250)
  addSolve(ms, penalty, from, cross)
  to('idle')
  passBy()
}
export function cancel() {
  clearTimeout(holding)
  host().cancelAnimationFrame(frame)
  inspectAt = 0
  useClock.setState({ call: '' })
  to('idle')
  notify('Not saved')
}

const WORDS = { 8: 'Eight seconds', 12: 'Twelve seconds' }
function callOut(call: '' | '8' | '12') {
  if (useClock.getState().call === call) return
  useClock.setState({ call })
  if (!call || get().options.inspect !== 'voice' || typeof speechSynthesis === 'undefined') return
  const words = new SpeechSynthesisUtterance(WORDS[call])
  words.lang = 'en'
  words.rate = 1.15
  speechSynthesis.speak(words)
}

function tick() {
  const { live } = get().options, time = host().performance.now()
  if (phase() === 'solving') {
    const text = clip(Math.max(0, time - started))
    if (live === 'hidden') face.show('Solve', true); else face.show(live === 'seconds' ? text.slice(0, -3) : text)
  } else if (inspectAt) {
    const seconds = Math.max(0, time - inspectAt) / 1000
    face.show(seconds >= 17 ? 'DNF' : seconds >= 15 ? '+2' : String(Math.ceil(15 - seconds)))
    callOut(seconds >= 12 ? '12' : seconds >= 8 ? '8' : '')
  } else return
  frame = host().requestAnimationFrame(tick)
}

/* A phone on the table would go dark halfway a long solve, or between two of them. */
let awake: WakeLockSentinel | null = null, sleepAt: ReturnType<typeof setTimeout> | undefined
function stayAwake() {
  clearTimeout(sleepAt)
  sleepAt = setTimeout(() => { if (phase() === 'solving') return stayAwake(); void awake?.release(); awake = null }, 240_000)
  if (!awake || awake.released) void navigator.wakeLock?.request('screen').then((lock) => { awake = lock }, () => {})
}
