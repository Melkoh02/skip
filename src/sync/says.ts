/* What to tell about syncing, in words. */
import { shown } from '../model/averages'
import { eventBy, eventOf } from '../model/events'
import type { Solve } from '../model/types'
import { book, nameOf } from '../store'
import type { Account } from './account'

const count = (n: number) => `${n.toLocaleString('en')} ${n === 1 ? 'solve' : 'solves'}`

export function saysSync({ sync, first, sent }: Pick<Account, 'sync' | 'first' | 'sent'>, online = navigator.onLine): string {
  if (sync === 'synced') return 'Everything here is in your account.'
  if (sync === 'attention') return 'Some changes can’t sync. They are safe on this device.'
  if (sync === 'updateNeeded') return 'Another device has a newer Skip. Reload this page.'
  if (sync === 'waiting') return online ? 'Your account doesn’t answer. Skip keeps trying, and your solves are safe on this device.' : 'No internet. Your solves wait here and go up by themselves.'
  if (first) { const n = book().every().length; return n ? `Getting your solves, ${n.toLocaleString('en')} so far.` : 'Getting your solves.' }
  return sent === null ? 'Syncing.' : `Sending your solves, ${Math.round(sent * 100)}% done.`
}

/** The newest solve of all sessions, which tells whether two devices have the same. */
export function newest(): { solve: Solve; total: string; text: string; place: string } | null {
  const all = book().every()
  let solve: Solve | undefined
  for (const one of all) if (!one.s.startsWith('train:') && (!solve || one.at > solve.at)) solve = one
  if (!solve) return null
  const at = new Date(solve.at), today = at.toDateString() === new Date().toDateString()
  const when = at.toLocaleString('en', { hour: 'numeric', minute: '2-digit', ...(!today && { day: 'numeric', month: 'short' }) }), place = `${eventBy(eventOf(solve.s)).name}, ${nameOf(solve.s)}`
  return { solve, total: count(all.length), text: `Newest: ${shown(solve)}, ${when}, in ${place}`, place }
}
