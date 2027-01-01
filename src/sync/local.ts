/*
 * Everything is kept in IndexedDB, one row for each block of solves, session, training set, case
 * and option. A row also knows when it was last edited and whether the account has it yet.
 * Deleted rows leave a marker, so another device can hear about it.
 */
import { cleanItem, merged } from '../model/clean'
import { KINDS, type Change, type Item, type Kind } from '../model/types'

export const SCHEMA_VERSION = 1
/** Firestore takes 10 MB at once, but a slow connection has to get it there within half a minute. */
const MOST_AT_ONCE = 1_000_000

/** A row as it travels to the account. */
export type SyncDoc = { id: string; kind: Kind; data: string; editedAt: number; deleted: boolean; schemaVersion: number }
type Row = { id: string; kind: Kind; item: Item | null; editedAt: number; /** Not in the account yet. */ dirty?: 1; /** Versions this device sent or received: anything else came from another device. */ seen?: number[] }
type Known = { cursor: number; offset: number; owner: string; device: string }

let opened: Promise<IDBDatabase> | null = null

function open() {
  return (opened ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('skip', 1)
    request.onupgradeneeded = () => {
      // Only rows that have `dirty` are in this index.
      request.result.createObjectStore('rows', { keyPath: 'id' }).createIndex('dirty', 'dirty')
      request.result.createObjectStore('known')
    }
    request.onsuccess = () => {
      // A newer version in another window has to be able to change the database.
      request.result.onversionchange = () => { request.result.close(); opened = null }
      request.result.onclose = () => { opened = null }
      resolve(request.result)
    }
    request.onerror = () => { opened = null; reject(request.error) }
  }))
}

const got = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error) })

/** Runs work in one transaction: all of it is stored, or none. */
async function inOne<T>(mode: IDBTransactionMode, work: (rows: IDBObjectStore, known: IDBObjectStore) => Promise<T>): Promise<T> {
  const transaction = (await open()).transaction(['rows', 'known'], mode)
  const finished = new Promise<void>((resolve, reject) => { transaction.oncomplete = () => resolve(); transaction.onabort = () => reject(transaction.error) })
  finished.catch(() => {})
  const result = await work(transaction.objectStore('rows'), transaction.objectStore('known')).catch((error) => { try { transaction.abort() } catch { /* It already ended. */ } throw error })
  await finished
  return result
}

export const getKnown = <K extends keyof Known>(key: K) => inOne('readonly', (_, known) => got<Known[K] | undefined>(known.get(key)))
export const setKnown = <K extends keyof Known>(key: K, value: Known[K]) => inOne('readwrite', async (_, known) => { known.put(value, key) })

/** An id means the same kind everywhere, and no two kinds share one. */
const rowId = ({ kind, id }: { kind: Kind; id: string }) => (kind === 'blocks' || kind === 'edits' ? id : `${kind}:${id}`)
const itemId = (kind: Kind, id: string) => (kind === 'blocks' || kind === 'edits' ? id : id.slice(kind.length + 1))
const changeOf = (kind: Kind, id: string, item: Item | null) => ({ kind, id: itemId(kind, id), item }) as Change

export async function loadAll(): Promise<Change[]> {
  const rows = await inOne('readonly', (store) => got<Row[]>(store.getAll()))
  return rows.flatMap((row) => {
    const item = KINDS.includes(row.kind) && row.item && cleanItem(row.kind, row.item)
    return item ? [changeOf(row.kind, row.id, item)] : []
  })
}

export function storeChanges(changes: Change[], now = Date.now()) {
  return inOne('readwrite', async (rows, known) => {
    const time = now + ((await got<number | undefined>(known.get('offset'))) ?? 0)
    for (const change of changes) {
      const id = rowId(change), was = await got<Row | undefined>(rows.get(id))
      rows.put({ id, kind: change.kind, item: change.item, editedAt: Math.max(time, (was?.editedAt ?? 0) + 1), dirty: 1, seen: was?.seen } satisfies Row)
    }
  })
}

export const pendingCount = () => inOne('readonly', (rows) => got(rows.index('dirty').count()))

/** The next ones to send, as many as fit in one go. */
export async function pendingDocs(limit: number): Promise<SyncDoc[]> {
  const some = await inOne('readonly', (rows) => got<Row[]>(rows.index('dirty').getAll(null, limit)))
  const docs: SyncDoc[] = []
  let size = 0
  for (const { id, kind, item, editedAt } of some) {
    const data = item ? JSON.stringify(item) : ''
    size += data.length
    if (docs.length && size > MOST_AT_ONCE) break
    docs.push({ id, kind, editedAt, deleted: !item, data, schemaVersion: SCHEMA_VERSION })
  }
  return docs
}

/** These are on their way. The answer may get lost, so they count as this device's from here on. */
export const markSending = (docs: SyncDoc[]) =>
  inOne('readwrite', async (rows) => {
    for (const doc of docs) {
      const row = await got<Row | undefined>(rows.get(doc.id))
      if (row) rows.put({ ...row, seen: saw(row.seen, doc.editedAt) })
    }
  })

/** The account has these now, except those edited again in the meantime. */
export const markSent = (docs: SyncDoc[]) =>
  inOne('readwrite', async (rows) => {
    for (const doc of docs) {
      const row = await got<Row | undefined>(rows.get(doc.id))
      if (row?.editedAt !== doc.editedAt) continue
      delete row.dirty
      rows.put(row)
    }
  })

const saw = (seen: number[] = [], editedAt: number) => (seen.includes(editedAt) ? seen : [...seen.slice(-7), editedAt])

/** Whether joining them added anything, in whatever order it is written. */
const sameSet = (a: Item, b: Item) => { const plain = (item: Item) => JSON.stringify(item, (_, value) => (value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([x], [y]) => (x < y ? -1 : 1))) : value)); return plain(a) === plain(b) }

function parsed(doc: SyncDoc) {
  try {
    return cleanItem(doc.kind, { ...JSON.parse(doc.data), id: itemId(doc.kind, doc.id) })
  } catch {
    return null
  }
}

/** Stores what other devices sent, where it is newer. Returns what changed. */
export const applyDocs = (docs: SyncDoc[], cursor?: number) =>
  inOne('readwrite', async (rows, known) => {
    const changes: Change[] = []
    for (const doc of docs) {
      if (!KINDS.includes(doc.kind)) continue
      const row = await got<Row | undefined>(rows.get(doc.id)), item = doc.deleted ? null : parsed(doc)
      if (!item && !doc.deleted) continue
      const text = row?.item ? JSON.stringify(row.item) : ''
      // Changed here and there since they last spoke: some kinds can keep both changes. Cases in a
      // set say when each was put in or out, so joining those is always safe.
      if (row?.item && item && text !== doc.data && (doc.kind === 'sets' || (row.dirty && !row.seen?.includes(doc.editedAt)))) {
        const mine = row.editedAt > doc.editedAt, both = merged(doc.kind, mine ? row.item : item, mine ? item : row.item)
        if (both && !sameSet(both, mine ? row.item : item)) {
          rows.put({ ...row, item: both, dirty: 1, editedAt: Math.max(row.editedAt, doc.editedAt) + 1, seen: saw(row.seen, doc.editedAt) } satisfies Row)
          changes.push(changeOf(doc.kind, doc.id, both))
          continue
        }
      }
      // Edited here on top of that version, so this one is newer, whatever the clock said when.
      if (row?.dirty && row.editedAt <= doc.editedAt && row.seen?.includes(doc.editedAt) && text !== doc.data) {
        rows.put({ ...row, editedAt: doc.editedAt + 1 })
        continue
      }
      // At the very same moment, what the account has wins, so every device ends up with the same.
      if (row && (row.editedAt > doc.editedAt || (row.editedAt === doc.editedAt && text === doc.data))) {
        if (!row.dirty) continue
        // Sent before, but the answer never came.
        if (row.editedAt === doc.editedAt) delete row.dirty
        // Remembered, so correctFuture doesn't bring this edit back to before that version.
        rows.put({ ...row, seen: saw(row.seen, doc.editedAt) })
        continue
      }
      rows.put({ id: doc.id, kind: doc.kind, item, editedAt: doc.editedAt, seen: saw(row?.seen, doc.editedAt) } satisfies Row)
      changes.push(changeOf(doc.kind, doc.id, item))
    }
    if (cursor !== undefined) known.put(Math.max(cursor, (await got<number | undefined>(known.get('cursor'))) ?? 0), 'cursor')
    return changes
  })

/**
 * Edits made while this device's clock was ahead would win from everything. Bring them back to now,
 * but not to before a version they were made on top of: the account would refuse them. It never has
 * versions from more than a day ahead.
 */
export const correctFuture = (serverNow: number) =>
  inOne('readwrite', async (rows) => {
    for (const row of await got<Row[]>(rows.index('dirty').getAll())) {
      if (row.editedAt <= serverNow) continue
      const before = (row.seen ?? []).filter((at) => at < row.editedAt && at < serverNow + 864e5)
      rows.put({ ...row, editedAt: Math.max(serverNow, ...before.map((at) => at + 1)) })
    }
  })

/** Forgets the account but keeps the solves, as if they were made here. */
export const startOver = () =>
  inOne('readwrite', async (rows, known) => {
    for (const row of await got<Row[]>(rows.getAll())) if (row.item) rows.put({ ...row, dirty: 1 }); else rows.delete(row.id)
    for (const key of ['cursor', 'offset', 'owner'] satisfies (keyof Known)[]) known.delete(key)
  })

/** Everything, also which device this is: its blocks stay in the account, and it starts new ones. */
export const clearAll = () => inOne('readwrite', async (rows, known) => { rows.clear(); known.clear() })
