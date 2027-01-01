/*
 * Every solve, put together from the blocks each device wrote. Solves are looked up by session,
 * in order. Nothing here touches the database: changes come back as rows to store.
 */
import { Timeline } from './averages'
import { newId, type Block, type Change, type Edits, type Solve } from './types'

const FULL = 250
/** Firestore takes at most 1 MB in one record, and big scrambles are long. */
const HEAVY = 200_000
const weight = (solve: Solve) => 150 + solve.scr.length + (solve.note?.length ?? 0)

export class Book {
  device: string
  private all = new Map<string, Solve>()
  private home = new Map<string, string>()
  private blocks = new Map<string, Block>()
  private edits = new Map<string, Edits>()
  private lines = new Map<string, Timeline>()
  private open: { block: Block; weight: number } | null = null

  constructor(device: string) { this.device = device }

  line(session: string): Timeline {
    let line = this.lines.get(session)
    if (!line) this.lines.set(session, line = new Timeline())
    return line
  }
  get(id: string) { const solve = this.all.get(id); return solve && !solve.gone ? solve : undefined }
  has(id: string) { return this.all.has(id) }
  /** When it last changed, deleted or not. */
  changedAt(id: string) { return this.all.get(id)?.t ?? 0 }
  /** Every solve there is, in no order. */
  every() { return [...this.all.values()].filter((solve) => !solve.gone) }
  sessions() { return [...this.lines].filter(([, line]) => line.solves.length).map(([id]) => id) }

  /** Takes in rows from the database or another device. */
  read(changes: Change[]) {
    const touched = new Set<string>()
    for (const change of changes) {
      if (change.kind !== 'blocks' && change.kind !== 'edits') continue
      if (!change.item) continue
      if (change.kind === 'blocks') {
        this.blocks.set(change.id, change.item)
        for (const solve of change.item.solves) if (!this.home.has(solve.id) || change.item.device === this.device) this.home.set(solve.id, change.id)
      } else this.edits.set(change.id, change.item)
      for (const solve of change.item.solves) this.keep(solve, touched)
    }
    this.arrange(touched)
    this.open = null
  }

  /** The later change wins. At the very same moment every device has to pick the same one. */
  private keep(solve: Solve, touched: Set<string>) {
    const was = this.all.get(solve.id)
    if (was && (was.t > solve.t || (was.t === solve.t && JSON.stringify(was) >= JSON.stringify(solve)))) return
    this.all.set(solve.id, solve)
    touched.add(solve.s)
    if (was) touched.add(was.s)
  }
  private arrange(sessions: Set<string>) {
    if (!sessions.size) return
    const found = new Map([...sessions].map((id): [string, Solve[]] => [id, []]))
    for (const solve of this.all.values()) if (!solve.gone) found.get(solve.s)?.push(solve)
    for (const [id, solves] of found) {
      solves.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1))
      const line = this.line(id)
      line.solves = solves
      line.changedFrom(0)
    }
  }

  private room(): { block: Block; weight: number } {
    if (!this.open) {
      const block = [...this.blocks.values()].filter(({ device }) => device === this.device).sort((a, b) => a.solves.length - b.solves.length)[0]
      if (block) this.open = { block, weight: block.solves.reduce((sum, solve) => sum + weight(solve), 0) }
    }
    if (!this.open || this.open.block.solves.length >= FULL || this.open.weight > HEAVY) {
      const block: Block = { id: `b:${this.device}:${Date.now().toString(36)}${newId().slice(0, 4)}`, device: this.device, solves: [] }
      this.open = { block, weight: 0 }
    }
    return this.open
  }

  /** Adds solves, or stores a newer version of ones that are here. Returns the rows to store. */
  write(solves: Solve[]): Change[] {
    const rows = new Map<string, Change>(), touched = new Set<string>()
    for (const solve of solves) {
      const was = this.all.get(solve.id), home = this.blocks.get(this.home.get(solve.id) ?? '')
      if (was && !home) continue
      if (!was || !home) {
        const room = this.room(), block = { ...room.block, solves: [...room.block.solves, solve] }
        room.block = block
        room.weight += weight(solve)
        this.blocks.set(block.id, block)
        this.home.set(solve.id, block.id)
        rows.set(block.id, { kind: 'blocks', id: block.id, item: block })
      } else if (home.device === this.device) {
        const block = { ...home, solves: home.solves.map((one) => (one.id === solve.id ? solve : one)) }
        this.blocks.set(block.id, block)
        if (this.open?.block.id === block.id) this.open.block = block
        rows.set(block.id, { kind: 'blocks', id: block.id, item: block })
      } else {
        const id = `e:${this.device}:${home.id}`, old = this.edits.get(id)
        const edits: Edits = { id, device: this.device, block: home.id, solves: [...(old?.solves ?? []).filter((one) => one.id !== solve.id), solve] }
        this.edits.set(id, edits)
        rows.set(id, { kind: 'edits', id, item: edits })
      }
      this.all.set(solve.id, solve)
      const line = this.line(solve.s), index = was ? line.solves.findIndex(({ id }) => id === solve.id) : -1
      if (!was && (line.solves.at(-1)?.at ?? 0) <= solve.at) line.solves.push(solve) // The usual: one more at the end.
      else if (index >= 0 && !solve.gone && was!.s === solve.s && was!.at === solve.at) { line.solves[index] = solve; line.changedFrom(index) }
      else { touched.add(solve.s); if (was) touched.add(was.s) }
    }
    this.arrange(touched)
    return [...rows.values()]
  }
}
