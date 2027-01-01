/*
 * Where the app is: normally this page, or a small window that stays on top of everything.
 * The whole app moves there and back, so the timer, its keys and its sizes ask this file which
 * window to listen to.
 */
import { get, notify, set } from './store'

type SmallWindows = { requestWindow: (size: { width: number; height: number }) => Promise<Window> }
/** Only Chrome and Edge on a computer have it, and TypeScript doesn't know it yet. */
const small = (window as unknown as { documentPictureInPicture?: SmallWindows }).documentPictureInPicture
export const canStayOnTop = !!small

let here: Window = window
export const host = () => here

type Listen = (where: Window) => () => void
const listening = new Map<Listen, () => void>()
/** Runs for the window the app is in, and again when it moves. */
export function onHost(listen: Listen) {
  listening.set(listen, listen(here))
  return () => { listening.get(listen)?.(); listening.delete(listen) }
}
function moveTo(where: Window) {
  for (const stop of listening.values()) stop()
  here = where
  where.document.body.append(document.getElementById('root') ?? here.document.getElementById('root')!)
  for (const listen of listening.keys()) listening.set(listen, listen(where))
}

let opened: Window | null = null
export async function stayOnTop() {
  if (!small) return notify('Only Chrome and Edge on a computer can do that')
  if (opened) return opened.focus()
  const root = document.getElementById('root')!
  try {
    opened = await small.requestWindow({ width: 380, height: 300 })
  } catch { return notify('The browser didn’t allow it') }
  for (const sheet of document.querySelectorAll<HTMLLinkElement | HTMLStyleElement>('link[rel=stylesheet], style')) {
    const copy = sheet.cloneNode(true) as HTMLLinkElement
    if ((sheet as HTMLLinkElement).href) copy.href = (sheet as HTMLLinkElement).href
    opened.document.head.append(copy)
  }
  opened.document.title = 'Skip'
  opened.document.documentElement.lang = 'en'
  set({ small: true, sheets: [], bar: null, page: 'timer' })
  moveTo(opened)
  opened.addEventListener('pagehide', () => {
    opened = null
    document.body.append(root)
    moveTo(window)
    set({ small: false })
  }, { once: true })
}
export const comeBack = () => opened?.close()

export type Shape = 'mini' | 'flat' | 'phone' | 'side' | 'tall' | 'wide'
export const isTouch = () => matchMedia('(pointer: coarse)').matches
/** One of six shapes, from the size of the window and whether it is touched. */
export function shapeOf(w: number, h: number, touch: boolean): Shape {
  if (!touch && w < 480 && h < 420) return 'mini'
  return h < 500 && w > h ? 'flat' : w < 700 ? (touch ? 'phone' : 'side') : w < 900 ? 'tall' : 'wide'
}
export const canHear = () => get().ready && !get().elsewhere
