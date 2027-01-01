/* Makes scrambles. cubing.js does the work in a worker of its own, fetched the first time. */
import type { KPattern } from 'cubing/kpuzzle'
import { CASES } from '../cube/cases'
import type { Case } from '../model/types'

async function load() {
  const [{ randomScrambleForEvent }, { experimentalSolve3x3x3IgnoringCenters: solve, setSearchDebug }, { cube3x3x3 }, { Alg }] = await Promise.all([import('cubing/scramble'), import('cubing/search'), import('cubing/puzzles'), import('cubing/alg')])
  setSearchDebug({ logPerf: false })
  return { randomScrambleForEvent, solve, cube: await cube3x3x3.kpuzzle(), Alg }
}
let loaded: ReturnType<typeof load> | null = null
const library = () => (loaded ??= load().catch((error) => { loaded = null; throw error }))

export async function scrambleFor(event: string) {
  const { randomScrambleForEvent } = await library()
  return (await randomScrambleForEvent(event)).toString()
}

const any = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)]
const TURNS = ['', 'U', 'U2', "U'"]
/** As often as they come up in a solve. What is left over is a skip. */
function usual(set: 'PLL' | 'OLL') {
  let left = Math.random()
  return CASES.find((one) => one.set === set && (left -= one.odds) < 0)?.alg ?? ''
}
const ROTATIONS = ['', 'x', 'x2', "x'", 'z', "z'"].flatMap((a) => ['', 'y', 'y2', "y'"].map((b) => `${a} ${b}`.trim()))
function upright(pattern: KPattern): KPattern {
  for (const rotation of ROTATIONS) {
    const turned = pattern.applyAlg(rotation)
    if (turned.patternData.CENTERS.pieces.every((piece, i) => piece === i)) return turned
  }
  return pattern
}
/** The library solves with the last layer on top. Scrambles are done with white on top, so it goes below. */
const turnedOver = (moves: string) => moves.replace(/[UDLR]/g, (face) => ({ U: 'D', D: 'U', L: 'R', R: 'L' })[face]!)

/** A scramble that leaves this case once the steps before it are done. Everything after it is random. */
export async function scrambleToCase(one: Case) {
  const { solve, cube, Alg } = await library()
  let cubeNow = cube.defaultPattern().applyAlg(any(TURNS))
  if (one.set !== 'PLL') cubeNow = upright(cubeNow.applyAlg(usual('PLL')))
  if (one.set === 'F2L') cubeNow = upright(cubeNow.applyAlg(any(TURNS)).applyAlg(usual('OLL')))
  cubeNow = upright(cubeNow.applyAlg(new Alg(one.alg).invert()).applyAlg(any(TURNS)))
  return turnedOver((await solve(cubeNow)).invert().experimentalSimplify({ cancel: true }).toString())
}
