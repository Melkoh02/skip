/* A cube of any size as a pile of stickers, enough to draw scrambles and check algorithms. */
import type { Case } from '../model/types'

type Spot = number[]
type Sticker = { p: Spot; d: Spot; c: string; home: Spot; was: Spot }
export type Cube = { n: number; all: Sticker[] }

const AXES: Record<string, [number, number]> = { R: [0, 1], L: [0, -1], U: [1, 1], D: [1, -1], F: [2, 1], B: [2, -1] }
const SLICES: Record<string, string> = { M: 'L', E: 'D', S: 'F' }, TURNS: Record<string, string> = { x: 'R', y: 'U', z: 'F' }
const same = (a: Spot, b: Spot) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2]

export function newCube(n = 3): Cube {
  const all: Sticker[] = []
  for (const [c, [axis, side]] of Object.entries(AXES))
    for (let a = 1 - n; a < n; a += 2) for (let b = 1 - n; b < n; b += 2) {
      const p: Spot = []; p[axis] = side * (n - 1); p[(axis + 1) % 3] = a; p[(axis + 2) % 3] = b
      const d = [0, 0, 0]; d[axis] = side
      all.push({ p, d, c, home: p, was: d })
    }
  return { n, all }
}
/** A quarter turn, clockwise as seen from the positive end. */
const quarter = ([x, y, z]: Spot, axis: number): Spot => axis === 0 ? [x, z, -y] : axis === 1 ? [-z, y, x] : [y, -x, z]

export function turn(cube: Cube, move: string) {
  const m = /^(\d*)([RLUDFBMESxyzrludfb])(w?)(2?)('?)$/.exec(move)
  if (!m) return false
  const [, deep, letter, wide, two, back] = m
  let face = letter
  const n = cube.n, big = face.toUpperCase()
  let from = n - 1, to = n - 1
  if (TURNS[face]) { face = TURNS[face]; to = 1 - n }
  else if (SLICES[face]) { face = SLICES[face]; from = n - 3; to = 3 - n }
  else if (wide || face !== big) { face = big; to = n - 1 - 2 * ((+deep || 2) - 1) }
  const [axis, side] = AXES[face]
  let times = two ? 2 : 1
  if ((back ? -1 : 1) * side < 0 && !two) times = 3
  for (const s of cube.all) {
    const depth = s.p[axis] * side
    if (depth <= from && depth >= to) for (let i = 0; i < times; i++) { s.p = quarter(s.p, axis); s.d = quarter(s.d, axis) }
  }
  return true
}
export const moves = (text: string) => text.replace(/[’`]/g, "'").replace(/[()]/g, ' ').trim().split(/\s+/).filter(Boolean)
export const apply = (cube: Cube, text: string) => moves(text).every((m) => turn(cube, m))
export const undoing = (text: string) => moves(text).reverse().map((m) => m.endsWith("'") ? m.slice(0, -1) : m.endsWith('2') ? m : m + "'").join(' ')

const centre = (cube: Cube, c: string) => cube.all.find((s) => s.c === c && s.p.filter(Boolean).length === 1)!
function upright(cube: Cube) {
  for (const a of ['', 'x', 'x2', "x'", 'z', "z'"]) {
    if (a) turn(cube, a)
    if (centre(cube, 'U').d[1] === 1) break
    if (a) apply(cube, undoing(a))
  }
  for (let i = 0; i < 4 && centre(cube, 'F').d[2] !== 1; i++) turn(cube, 'y')
  return cube
}
/** The state an algorithm solves, held the way the algorithm expects it. */
function caseCube(alg: string): Cube {
  for (const a of ['', 'x', 'x2', "x'", 'z', "z'"]) for (const b of ['', 'y', 'y2', "y'"]) {
    const cube = newCube(); apply(cube, a + ' ' + b); apply(cube, undoing(alg))
    if (centre(cube, 'U').d[1] === 1 && centre(cube, 'F').d[2] === 1) return cube
  }
  return newCube()
}
const pictures = new Map<string, string>()
function once(key: string, make: () => string) {
  let picture = pictures.get(key)
  if (picture === undefined) {
    if (pictures.size > 400) pictures.clear()
    pictures.set(key, picture = make())
  }
  return picture
}

/** Whether these moves solve the case, from any side, with or without a last turn of the top. */
export function solvesCase(item: Pick<Case, 'set' | 'alg'>, alg: string) {
  const list = moves(alg)
  if (!list.length) return false
  for (const before of ['', 'U', 'U2', "U'"]) {
    const cube = caseCube(item.alg)
    if (before) turn(cube, before)
    if (!apply(cube, alg)) return false
    upright(cube)
    for (let i = 0; i < 4; i++) {
      if (cube.all.every((s) => {
        if (item.set === 'PLL' || s.home[1] < 2) return same(s.p, s.home) && same(s.d, s.was)
        return item.set === 'OLL' && s.c === 'U' ? s.d[1] === 1 : true
      })) return true
      turn(cube, 'U')
    }
  }
  return false
}

const PAINT: Record<string, string> = { U: 'var(--white)', D: 'var(--yellow)', F: 'var(--green)', B: 'var(--blue)', R: 'var(--red)', L: 'var(--orange)' }
/* Algorithms are drawn with yellow on top. */
const FLIP: Record<string, string> = { U: 'var(--yellow)', D: 'var(--white)', F: 'var(--green)', B: 'var(--blue)', R: 'var(--orange)', L: 'var(--red)' }
const square = (x: number, y: number, s: number, fill: string) => `<rect x="${(x + .05).toFixed(2)}" y="${(y + .05).toFixed(2)}" width="${(s - .1).toFixed(2)}" height="${(s - .1).toFixed(2)}" rx=".16" fill="${fill}"/>`

/** The scrambled cube, unfolded. */
export function netPicture(n: number, scramble: string) {
  return once('net' + n + scramble, () => {
    const cube = newCube(n); apply(cube, scramble)
    const gap = n * .09, at = (v: number) => (v + n - 1) / 2, back = (v: number) => (n - 1 - v) / 2
    let out = ''
    for (const s of cube.all) {
      const [x, y, z] = s.p, f = s.d
      const [col, row, u, v] = f[1] === 1 ? [1, 0, at(x), at(z)] : f[1] === -1 ? [1, 2, at(x), back(z)] : f[2] === 1 ? [1, 1, at(x), back(y)] : f[2] === -1 ? [3, 1, back(x), back(y)] : f[0] === 1 ? [2, 1, back(z), back(y)] : [0, 1, at(z), back(y)]
      out += square(col * (n + gap) + u, row * (n + gap) + v, 1, PAINT[s.c])
    }
    return `<svg class="net" viewBox="0 0 ${4 * n + 3 * gap} ${3 * n + 2 * gap}" role="img" aria-label="The scrambled cube, unfolded">${out}</svg>`
  })
}
/** Where each piece has to go. Two that trade places share one line. */
function arrows(cube: Cube) {
  type Step = { p: Spot; home: Spot }
  const at = (p: Spot) => [p[0] / 2 + 2, p[2] / 2 + 2], seen = new Set<Step>()
  // Some algorithms leave the top layer turned, so take the turn that moves the fewest pieces.
  const top = cube.all.filter((s) => s.d[1] === 1), spin = (p: Spot, n: number): Spot => n ? spin(quarter(p, 1), n - 1) : p
  const go: Step[] = [0, 1, 2, 3].map((n) => top.map((s) => ({ p: s.p, home: spin(s.home, n) })).filter((s) => !same(s.p, s.home))).sort((a, b) => a.length - b.length)[0]
  return go.map((s) => {
    const back = go.find((t) => same(t.p, s.home) && same(t.home, s.p))
    if (seen.has(s)) return ''
    if (back) seen.add(back)
    const [a, b] = at(s.p), [c, d] = at(s.home), l = Math.hypot(c - a, d - b), u = (c - a) / l, v = (d - b) / l, e = .24
    const x1 = a + u * (back ? e : .1), y1 = b + v * (back ? e : .1), x2 = c - u * e, y2 = d - v * e
    const head = (x: number, y: number, u: number, v: number) => `M${x - u * .24 - v * .17} ${y - v * .24 + u * .17}L${x} ${y}L${x - u * .24 + v * .17} ${y - v * .24 - u * .17}`
    return `<path d="M${x1} ${y1}L${x2} ${y2}${head(x2, y2, u, v)}${back ? head(x1, y1, -u, -v) : ''}" stroke="#1d1a10" stroke-width=".125" stroke-linecap="round" stroke-linejoin="round"/>`
  }).join('').replace(/\d+\.\d{3,}/g, (n) => (+n).toFixed(2))
}
/** A case: the last layer from above, or the front and right sides for F2L. */
export function casePicture(item: Case) {
  return once(item.set + item.id, () => {
    const cube = caseCube(item.alg), off = '#3d3d3d'
    let out = ''
    if (item.set !== 'F2L') {
      for (const s of cube.all) {
        const [x, y, z] = s.p
        if (y !== 2) continue
        const fill = item.set === 'PLL' || s.c === 'U' ? FLIP[s.c] : off
        const u = x / 2 + 1, v = z / 2 + 1
        if (s.d[1] === 1) out += square(u + .5, v + .5, 1, fill)
        else {
          const [a, b, w, h] = s.d[2] === 1 ? [u + .5, 3.56, 1, .36] : s.d[2] === -1 ? [u + .5, .08, 1, .36] : s.d[0] === 1 ? [3.56, v + .5, .36, 1] : [.08, v + .5, .36, 1]
          out += `<rect x="${a + .05}" y="${b + .0}" width="${w - .1}" height="${h - (h === 1 ? .1 : 0)}" rx=".12" fill="${fill}"/>`
        }
      }
      if (item.set === 'PLL') out += `<g class="arrows">${arrows(cube)}</g>`
      return `<svg viewBox="0 0 4 4" aria-hidden="true">${out}</svg>`
    }
    const spot = (x: number, y: number, z: number) => [2.6 + (x - z) * .866, 1.5 + (x + z) * .5 - y].map((v) => v.toFixed(3)).join()
    for (const s of cube.all) {
      const [x, y, z] = s.p.map((v) => v / 2 + .5), d = s.d
      const pair = s.home[0] === 2 && s.home[2] === 2 && s.home[1] < 2, low = s.home[1] < 2
      const fill = pair ? FLIP[s.c] : off, dim = pair ? '' : low ? ' opacity=".75"' : ' opacity=".38"'
      const e = .05, X = x - .5, Y = y - .5, Z = z - .5, a = X + e, b = X + 1 - e, h = Y + 1 - e, l = Y + e, g = Z + e, k = Z + 1 - e
      const q = d[1] === 1 ? [[a, 2, g], [b, 2, g], [b, 2, k], [a, 2, k]] : d[2] === 1 ? [[a, h, 2], [b, h, 2], [b, l, 2], [a, l, 2]] : d[0] === 1 ? [[2, h, g], [2, h, k], [2, l, k], [2, l, g]] : null
      if (q) out += `<polygon points="${q.map((p) => spot(p[0], p[1], p[2])).join(' ')}" fill="${pair ? fill : low ? LOW[s.c] : off}"${dim} stroke-linejoin="round"/>`
    }
    return `<svg viewBox="-.15 -1.65 5.5 6.3" aria-hidden="true">${out}</svg>`
  })
}
const LOW: Record<string, string> = { U: '#3d3d3d', D: '#5c5c5c', F: '#3c5547', B: '#3b4a5c', R: '#5f4a36', L: '#5a3a38' }
