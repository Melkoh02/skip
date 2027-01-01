import {
  collection, doc, getDocFromServer, getDocsFromServer, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, startAfter, Timestamp, where, writeBatch,
  type Firestore, type QueryDocumentSnapshot,
} from 'firebase/firestore'
import { RefusedError, type Cloud, type Page } from './engine'
import type { SyncDoc } from './local'

/** A block of solves can be 200 kB. It starts small for a slow phone, and asks for more at once when that goes fast. */
const PAGE = { least: 5, most: 40 }
const FAST = 3_000
/** Firestore keeps trying without ever failing when there is no connection. */
const TIMEOUT = 30_000

function orTimeOut<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('No answer from the server')), TIMEOUT) })
  return Promise.race([work, late]).finally(() => clearTimeout(timer))
}
const isRefused = (error: unknown) => String((error as { code?: string } | null)?.code).endsWith('permission-denied')

function toPage(snapshots: QueryDocumentSnapshot[]): Page {
  let cursor = 0
  const docs = snapshots.map((snapshot) => {
    const { updatedAt, ...record } = snapshot.data() as Omit<SyncDoc, 'id'> & { updatedAt: Timestamp }
    cursor = Math.max(cursor, updatedAt.toMillis())
    return { ...record, id: snapshot.id }
  })
  return { docs, cursor }
}

/** The person's records in Firestore, at `users/{uid}/records`. */
export class FirestoreCloud implements Cloud {
  private db: Firestore
  private uid: string
  private renew: () => Promise<unknown>
  /** A download that stopped halfway goes on from here. */
  private left: { from: number | null; last?: QueryDocumentSnapshot } | null = null
  private size = PAGE.least

  constructor(db: Firestore, uid: string, /** Gets a new sign-in token. */ renew: () => Promise<unknown> = async () => {}) {
    this.db = db
    this.uid = uid
    this.renew = renew
  }

  private get records() { return collection(this.db, 'users', this.uid, 'records') }
  private get clock() { return doc(this.db, 'users', this.uid, 'meta', 'clock') }
  private since(cursor: number | null) {
    const byTime = orderBy('updatedAt')
    return cursor === null ? query(this.records, byTime) : query(this.records, where('updatedAt', '>', Timestamp.fromMillis(cursor)), byTime)
  }

  /** The rules want a confirmed address, and an older token still says it isn't. */
  private async withNewToken<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work()
    } catch (error) {
      if (!isRefused(error)) throw error
      await orTimeOut(this.renew())
      return work()
    }
  }

  fetchSince(cursor: number | null, onPage: (page: Page) => Promise<void>) { return this.withNewToken(() => this.download(cursor, onPage)) }

  private async download(cursor: number | null, onPage: (page: Page) => Promise<void>) {
    // What changed since it stopped comes after the rest, so the same question still finds all of it.
    const left = (this.left ??= { from: cursor })
    for (;;) {
      const size = this.size, start = Date.now(), all = this.since(left.from)
      let page
      try {
        page = await orTimeOut(getDocsFromServer(left.last ? query(all, startAfter(left.last), limit(size)) : query(all, limit(size))))
      } catch (error) { this.size = PAGE.least; throw error }
      if (Date.now() - start < FAST) this.size = Math.min(PAGE.most, size * 2)
      if (page.docs.length) await onPage(toPage(page.docs))
      left.last = page.docs.at(-1) ?? left.last
      if (page.docs.length < size) { this.left = null; return }
    }
  }

  async commit(docs: SyncDoc[]) {
    const batch = writeBatch(this.db)
    for (const { id, ...record } of docs) batch.set(doc(this.records, id), { ...record, updatedAt: serverTimestamp() })
    try {
      await orTimeOut(batch.commit())
    } catch (error) {
      throw isRefused(error) ? new RefusedError() : error
    }
  }

  listen(cursor: number, onPage: (page: Page) => void, onError: () => void) {
    return onSnapshot(this.since(cursor), (snapshot) => {
      const arrived = snapshot.docChanges()
        .filter((change) => change.type !== 'removed')
        .map((change) => change.doc)
        // This device's own writes, before the server has given them a time.
        .filter((record) => !record.metadata.hasPendingWrites)
      if (arrived.length) onPage(toPage(arrived))
    }, onError)
  }

  /** Remove all of it, for someone who deletes their account. */
  async deleteEverything() {
    for (;;) {
      const page = await orTimeOut(getDocsFromServer(query(this.records, limit(PAGE.most))))
      const batch = writeBatch(this.db)
      for (const snapshot of page.docs) batch.delete(snapshot.ref)
      batch.delete(this.clock)
      await orTimeOut(batch.commit())
      // Until it is empty: a change that was on its way may have arrived in the meantime.
      if (!page.docs.length) return
    }
  }

  async clockOffset() {
    let start = 0
    await this.withNewToken(() => { start = Date.now(); return orTimeOut(setDoc(this.clock, { at: serverTimestamp() })) })
    const here = (start + Date.now()) / 2
    const stored = await orTimeOut(getDocFromServer(this.clock))
    return (stored.data() as { at: Timestamp }).at.toMillis() - here
  }
}
