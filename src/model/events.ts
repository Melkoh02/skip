export type Puzzle = { id: string; name: string; /** Stickers along an edge, for the cubes. */ size: number; /** What cubing.js calls the puzzle, for the others. */ puzzle?: string; also: string }

const ROWS: [string, string, number, string?, string?][] = [
  ['333', '3×3', 3], ['222', '2×2', 2], ['444', '4×4', 4], ['555', '5×5', 5], ['666', '6×6', 6], ['777', '7×7', 7],
  ['333oh', 'One-handed', 3, '', 'oh one handed'], ['333bf', '3×3 blind', 3, '', '3bld bld blindfolded'], ['333fm', 'Fewest moves', 3, '', 'fmc'], ['333mbf', 'Multi-blind', 3, '', 'mbld multi'],
  ['444bf', '4×4 blind', 4, '', '4bld'], ['555bf', '5×5 blind', 5, '', '5bld'], ['minx', 'Megaminx', 0, 'megaminx', 'mega'], ['pyram', 'Pyraminx', 0, 'pyraminx', 'pyra'],
  ['skewb', 'Skewb', 0, 'skewb'], ['sq1', 'Square-1', 0, 'square1', 'sq1 squan square1'], ['clock', 'Clock', 0, 'clock'], ['fto', 'FTO', 0, 'fto'],
]
export const EVENTS: Puzzle[] = ROWS.map(([id, name, size, puzzle, also = '']) => ({ id, name, size, puzzle, also }))
const byId = new Map(EVENTS.map((event) => [event.id, event]))
export const eventBy = (id: string): Puzzle => byId.get(id) ?? EVENTS[0]
export const isEvent = (id: string) => byId.has(id)

/** A session's id starts with its event, so its solves are never without one. */
export const eventOf = (session: string) => session.split(':')[0]
/** Every event has this session from the start. It is only stored once it gets another name. */
export const FIRST_NAME = 'Everyday'

export const CROSS = [
  { key: 'w', name: 'White', paint: 'var(--white)' }, { key: 'y', name: 'Yellow', paint: 'var(--yellow)' }, { key: 'r', name: 'Red', paint: 'var(--red)' },
  { key: 'o', name: 'Orange', paint: 'var(--orange)' }, { key: 'b', name: 'Blue', paint: 'var(--blue)' }, { key: 'g', name: 'Green', paint: 'var(--green)' },
]
export const crossBy = (key?: string) => CROSS.find((one) => one.key === key)
