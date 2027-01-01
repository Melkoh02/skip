/* Who is signed in, and the syncing that goes with it. */
import { create } from 'zustand'
import { forgetUndo } from '../actions'
import { useClock } from '../clock'
import { flush, receive, whenEdited, wipe as empty } from '../keep'
import { eventOf } from '../model/events'
import { book, get, notify, set as setSkip } from '../store'
import { canSignIn } from './config'
import { SyncEngine, type SyncStatus } from './engine'
import type { Person } from './firebase'
import { getKnown, pendingCount, setKnown, startOver } from './local'
import { newest } from './says'

export type Account = {
  state:
    | 'none'
    | 'loading'
    /** Has an account, but hasn't opened the link in the email. */
    | 'unverified'
    /** This device still holds changes that belong to someone else's account. */
    | 'stranger'
    | 'in'
  email: string
  hasPassword: boolean
  sync: SyncStatus
  /** Getting everything from the account for the first time. */
  first: boolean
  /** How far a large upload is, from 0 to 1. */
  sent: number | null
}
export const useAccount = create<Account>(() => ({ state: 'none', email: '', hasPassword: false, sync: 'syncing', first: false, sent: null }))
const set = useAccount.setState

/** Remembers that someone signed in here, so Firebase is only fetched for them. */
const MARK = 'skip-account'
const mark = (on: boolean) => { try { if (on) localStorage.setItem(MARK, '1'); else localStorage.removeItem(MARK) } catch { /* Then they open the account screen. */ } }
const marked = () => { try { return localStorage.getItem(MARK) === '1' } catch { return false } }

type Firebase = typeof import('./firebase')
let firebase: Promise<Firebase> | null = null
/** Fetches Firebase and starts to follow who is signed in. */
export const load = () =>
  (firebase ??= import('./firebase').then(
    (loaded) => { loaded.watch((person) => { inLine(() => follow(person)) }); return loaded },
    (error) => { firebase = null; throw error },
  ))

const wipe = async () => { forgetUndo(); await empty() }
let engine: SyncEngine | null = null
let engineFor = ''
let leaving = false
let line: Promise<unknown> = Promise.resolve()
const inLine = <T>(work: () => Promise<T>): Promise<T> => {
  const next = line.then(work)
  line = next.catch((error) => console.error(error))
  return next
}

export function startAccount() {
  if (!canSignIn) return
  whenEdited(() => engine?.changed())
  const wake = () => {
    if (!engine) return
    // Also on the way out, so the next device you pick up has it.
    void engine.sync()
    if (document.visibilityState !== 'visible') return
    void firebase?.then(async (loaded) => { if (await loaded.hasEnded()) { notify('You were signed out. Your solves are still on this device.'); await loaded.leave() } })
  }
  document.addEventListener('visibilitychange', wake)
  addEventListener('online', () => void engine?.sync())
  // Firestore itself keeps quiet about it.
  addEventListener('offline', () => { if (engine) set({ sync: 'waiting' }) })
  if (!marked()) return
  set({ state: 'loading' })
  load().catch(() => set({ state: 'none' }))
}

async function follow(person: Person | null) {
  if (leaving) return
  if (!person) {
    await stopSync()
    mark(false)
    return set({ state: 'none', email: '' })
  }
  mark(true)
  const { uid, email, hasPassword } = person
  if (!person.verified) return set({ state: 'unverified', email, hasPassword })
  const owner = await getKnown('owner')
  if (owner && owner !== uid) {
    await flush()
    if (await pendingCount()) return set({ state: 'stranger', email, hasPassword })
    await wipe()
  }
  await setKnown('owner', uid)
  set({ state: 'in', email, hasPassword })
  await startSync(uid)
}

async function startSync(uid: string) {
  if (engineFor === uid) return
  await stopSync()
  engineFor = uid
  const loaded = await load()
  await flush()
  const first = (await getKnown('cursor')) === undefined, empty = !book().every().length
  if (engineFor !== uid) return
  let most = 0
  set({ sync: 'syncing', first, sent: null })
  engine = new SyncEngine(loaded.cloudFor(uid), receive, (sync) => {
    if (sync !== 'syncing') most = 0
    if (sync === 'synced' && useAccount.getState().first) { set({ first: false }); if (empty) arrived() }
    set({ sync, sent: null })
  }, (left) => {
    most = Math.max(most, left)
    // A few are gone before anyone could read it.
    if (most > 10) set({ sent: 1 - left / most })
  })
  void engine.sync()
}
/** A new device opens where the last solve was made, and not at an empty session. */
function arrived() {
  const last = newest()
  if (!last) return
  const { s } = last.solve, now = get()
  if (useClock.getState().phase === 'idle' && !now.training && !book().line(now.session).solves.some(({ id }) => id === now.result?.id)) setSkip({ event: eventOf(s), session: s, result: null })
  notify(`${last.total} from your account`)
}
async function stopSync() {
  engineFor = ''
  const old = engine
  engine = null
  await old?.stop()
}

export const syncNow = () => void engine?.sync()
export const unsent = async () => { await flush(); return pendingCount() }

export async function confirmVerified() {
  const loaded = await load()
  if (!(await loaded.checkVerified())) return false
  await inLine(() => follow(loaded.currentPerson()))
  return true
}

/** Leaves, and takes the solves off this device. They stay in the account. */
export async function signOut() {
  const loaded = await load()
  await inLine(async () => {
    leaving = true
    try {
      await stopSync()
      // Emptied first: if this stops halfway, signing in again brings everything back.
      await wipe()
      mark(false)
      await loaded.leave()
      set({ state: 'none', email: '' })
    } finally { leaving = false }
  })
}
/** Leaves without touching what is on this device. */
export async function stepBack() {
  await (await load()).leave()
}
/** Drops the other person's unsent changes and goes on as whoever just signed in. */
export async function takeOver() {
  const loaded = await load()
  await inLine(async () => { await wipe(); await follow(loaded.currentPerson()) })
}

/** Deletes the account and all it holds. The solves stay on this device. Call confirmIdentity first. */
export async function deleteAccount() {
  const loaded = await load()
  await inLine(async () => {
    leaving = true
    await stopSync()
    try {
      await flush()
      // If deleting stops halfway, this device sends back what the account lost.
      await startOver()
      await loaded.deleteAccount()
      mark(false)
      set({ state: 'none', email: '' })
    } catch (error) {
      leaving = false
      await follow(loaded.currentPerson())
      throw error
    } finally { leaving = false }
  })
}

const PROBLEMS: Record<string, string> = {
  'invalid-credential': 'That email and password don’t match.', 'invalid-login-credentials': 'That email and password don’t match.', 'wrong-password': 'That email and password don’t match.',
  'user-not-found': 'That email and password don’t match.', 'user-mismatch': 'That is a different account.', 'invalid-email': 'That doesn’t look like an email address.',
  'invalid-new-email': 'That doesn’t look like an email address.', 'missing-email': 'Fill in your email address.', 'missing-password': 'Fill in your password.',
  'weak-password': 'Use at least 8 characters.', 'password-does-not-meet-requirements': 'Use at least 8 characters.', 'email-already-in-use': 'That address already has an account. Sign in instead.',
  'network-request-failed': 'There is no connection.', 'too-many-requests': 'Too many tries. Wait a few minutes.', 'quota-exceeded': 'Too many tries. Wait a few minutes.',
  'user-disabled': 'This account is turned off.', 'popup-blocked': 'The browser blocked Google’s window. Allow pop-ups and try again.',
}
const CANCELLED = ['popup-closed-by-user', 'cancelled-popup-request', 'user-cancelled']
/** What to tell the person, or nothing when they changed their mind. */
export function explain(error: unknown) {
  const code = String((error as { code?: string } | null)?.code ?? '').replace('auth/', '')
  if (CANCELLED.includes(code)) return ''
  if (!PROBLEMS[code]) console.warn('Account problem', error)
  return PROBLEMS[code] ?? (navigator.onLine ? 'That didn’t work. Try again.' : 'There is no connection.')
}
