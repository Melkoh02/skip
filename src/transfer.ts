/* Files in and out. */
import { keep } from './keep'
import { write } from './actions'
import { readFile, toCopy, toCsTimer, type Group, type Incoming } from './model/files'
import { eventBy, eventOf } from './model/events'
import type { Change } from './model/types'
import { book, get, nameOf, notify, only, set } from './store'

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
function save(text: string, name: string, done: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
  notify(done)
}
const items = (): Change[] => {
  const { sessions, sets, cases, options } = get()
  return [
    ...sessions.map((item): Change => ({ kind: 'sessions', id: item.id, item })), ...sets.map((item): Change => ({ kind: 'sets', id: item.id, item })),
    ...Object.values(cases).map((item): Change => ({ kind: 'cases', id: item.id, item })), ...Object.entries(options).map(([id, value]): Change => ({ kind: 'options', id, item: { id, value } })),
  ]
}
export function saveCopy() {
  save(toCopy({ solves: book().every(), items: items() }, today()), `skip-${today()}.json`, 'Everything is in your downloads')
  set({ backedUp: Date.now() })
}
export function saveForCsTimer() {
  const sessions = book().sessions().map((id) => ({ id, solves: book().line(id).solves, name: id.startsWith('train:') ? `Training ${get().sets.find((one) => `train:${one.id}` === id)?.name ?? id.slice(6)}` : `${eventBy(eventOf(id)).name} ${nameOf(id)}` }))
  save(toCsTimer(sessions), `skip-for-cstimer-${today()}.txt`, 'Open it in csTimer with its Import button')
}

export async function openFile(file: File) {
  try {
    const { sessions, sets, cases } = get()
    const found = readFile(await file.text(), { sessions, solves: book().every(), hasItem: (kind, id) => (kind === 'sessions' ? sessions.some((one) => one.id === id) : kind === 'sets' ? sets.some((one) => one.id === id) : kind === 'cases' ? id in cases : true) })
    only({ kind: 'import', found })
  } catch (error) { notify((error as Error).message) }
}
export function pickFile() {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.txt,.json,application/json,text/plain'
  input.onchange = () => { if (input.files?.[0]) void openFile(input.files[0]) }
  input.click()
}

export function bringIn({ items }: Incoming, groups: Group[]) {
  const order = Math.max(0, ...get().sessions.map((one) => one.order)) + 1
  keep([...items, ...groups.filter(({ isNew }) => isNew).map(({ session, name }, i): Change => ({ kind: 'sessions', id: session, item: { id: session, event: eventOf(session), name, order: order + i } }))])
  // Ones that were deleted here before come back too.
  const solves = groups.flatMap((group) => group.solves).map((solve) => ({ ...solve, t: Math.max(solve.t, book().changedAt(solve.id) + 1) }))
  if (solves.length) write(solves)
  const most = [...groups].sort((a, b) => b.solves.length - a.solves.length)[0]
  set({ sheets: [], page: 'times', training: null, result: null, ...(most && !most.session.startsWith('train:') && { event: eventOf(most.session), session: most.session }) })
  const places = new Set(groups.map(({ session }) => session)), where = places.size === 1 && !most.session.startsWith('train:') ? ` to ${eventBy(eventOf(most.session)).name}, ${nameOf(most.session)}` : ''
  notify(solves.length ? `${solves.length.toLocaleString('en')} ${solves.length === 1 ? 'solve' : 'solves'} added${where}` : 'Added what was missing')
}
