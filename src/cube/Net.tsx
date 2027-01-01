/* The picture of a scramble, for every puzzle. */
import { useEffect, useState } from 'react'
import { eventBy } from '../model/events'
import { Drawn } from '../ui/pieces'
import { netPicture } from './cube'

/** cubing.js has pictures of the puzzles that aren't cubes, in its own colours. These are ours. */
const COLOURS: Record<string, string> = {
  white: '#f4f4f2', '#ffffff': '#f4f4f2', yellow: '#f0c64a', '#f4f400': '#f0c64a', limegreen: '#58b981', '#44ee00': '#58b981', '#008800': '#58b981', '#99ff00': '#a9d65c',
  '#2266ff': '#5a9be6', '#0000ff': '#4a7fd0', '#3399ff': '#8cc8f0', red: '#e0635c', '#ff0000': '#e0635c', orange: '#ee9546', '#ff8000': '#ee9546', '#ff66cc': '#f0a0c4', '#8800dd': '#a07bd8', '#e8d0a0': '#ecdcb4', '#888888': '#9a9a9a', '#aaaaaa': '#a8a8a8', '#d8d8d8': '#333333',
}
/** The clock is blue all over, and most of it isn't a piece. */
const CLOCK: Record<string, string> = { '#113366': '#333333', '#446699': '#8a8a8a', '#CCDDEE': '#dededc', '#88AACC': '#9a9a9a', '#FFCC44': '#f0c64a', '#CC0000': '#e0635c', '#CC6600': '#ee9546' }
/** Browsers give a colour back as rgb(…), unless it has a name. */
const ours = (colour: string) => {
  const numbers = colour.match(/^rgb\((\d+), (\d+), (\d+)\)$/), hex = numbers ? `#${numbers.slice(1).map((one) => (+one).toString(16).padStart(2, '0')).join('')}` : colour.toLowerCase()
  return COLOURS[hex] ?? colour
}
async function drawOther(puzzle: string, scramble: string) {
  const { puzzles } = await import('cubing/puzzles')
  const [source, kpuzzle] = await Promise.all([puzzles[puzzle].svg(), puzzles[puzzle].kpuzzle()])
  const svg = new DOMParser().parseFromString(puzzle === 'clock' ? source.replace(/#[\dA-F]{6}\b/g, (colour) => CLOCK[colour] ?? colour) : source, 'image/svg+xml').documentElement as unknown as SVGSVGElement
  const at = (orbit: string, piece: number, turn: number) => svg.querySelector<SVGElement>(`[id="${orbit}-l${piece}-o${turn}"]`)
  const { patternData } = kpuzzle.defaultPattern().applyAlg(scramble), colours = new Map<SVGElement, string>()
  const fillOf = (from: SVGElement | null) => from?.style.fill || from?.getAttribute('fill') || ''
  for (const { orbitName, numPieces, numOrientations } of kpuzzle.definition.orbits) {
    const { pieces, orientation } = patternData[orbitName]
    for (let piece = 0; piece < numPieces; piece++) {
      for (let turn = 0; turn < numOrientations; turn++) {
        const here = at(orbitName, piece, turn), colour = fillOf(at(orbitName, pieces[piece], (numOrientations - orientation[piece] + turn) % numOrientations))
        if (here) colours.set(here, colour)
      }
    }
  }
  for (const [here, colour] of colours) here.style.fill = ours(colour)
  svg.removeAttribute('width'); svg.removeAttribute('height')
  svg.setAttribute('class', `net of-${puzzle}`)
  // Ids are for the whole page, and there can be two of these.
  const ids = new Set([...svg.querySelectorAll('use')].map((use) => (use.getAttribute('href') ?? use.getAttribute('xlink:href') ?? '').slice(1)))
  for (const one of svg.querySelectorAll('[id]')) if (!ids.has(one.id)) one.removeAttribute('id')
  for (const one of svg.querySelectorAll('title, style')) one.remove()
  return svg.outerHTML
}

export function Net({ event, scramble }: { event: string; scramble: string }) {
  const { size, puzzle, name } = eventBy(event), key = `${puzzle} ${scramble}`
  const [other, setOther] = useState({ key: '', svg: '' })
  useEffect(() => {
    if (!puzzle || !scramble) return
    let gone = false
    drawOther(puzzle, scramble).catch(() => '').then((svg) => { if (!gone) setOther({ key, svg }) })
    return () => { gone = true }
  }, [puzzle, scramble, key])
  if (!scramble) return null
  // Of several cubes, the first.
  if (size) return <Drawn svg={netPicture(size, scramble.split('\n')[0].replace(/^\d+[.)]\s*/, ''))} />
  return other.key === key || other.svg ? <Drawn svg={other.svg} /> : <p className="nonet">{name}</p>
}
