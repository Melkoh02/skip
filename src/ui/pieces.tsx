import { Fragment, type ComponentProps, type ReactNode } from 'react'
import { casePicture, moves } from '../cube/cube'
import type { Case } from '../model/types'

const PATHS = {
  timer: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5V9.5M9.5 2.5h5"/>', times: '<path d="M4 19V5M4 19h16M8 15l3.5-4 3 2.5L20 7"/>', algs: '<rect x="4" y="4" width="7" height="7" rx="1.6"/><rect x="13" y="4" width="7" height="7" rx="1.6"/><rect x="4" y="13" width="7" height="7" rx="1.6"/><rect x="13" y="13" width="7" height="7" rx="1.6"/>',
  find: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>', you: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c1-4 4-5.6 7.5-5.6s6.5 1.6 7.5 5.6"/>', down: '<path d="m6 9.5 6 6 6-6"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
  prev: '<path d="m14.5 6-6 6 6 6"/>', next: '<path d="m9.5 6 6 6-6 6"/>', again: '<path d="M4.5 12a7.5 7.5 0 1 0 2.3-5.4L4.5 9M4.5 4.5V9H9"/>', bin: '<path d="M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7"/>', tick: '<path d="m6 12.5 4 4 8-9"/>', plus: '<path d="M12 5.5v13M5.5 12h13"/>',
  gear: '<path d="M5 7h8M17 7h2M5 17h2M11 17h8"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>', keys: '<rect x="3" y="6.5" width="18" height="11" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M8 14h8"/>', eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/>',
  bolt: '<path d="M13 3 5.5 13.5H11L10 21l8-11h-5.5z"/>', cloud: '<path d="M7 18.5a4 4 0 0 1-.5-8 5.5 5.5 0 0 1 10.7-.5 4.3 4.3 0 0 1 .3 8.5z"/>', file: '<path d="M7 3.5h7l4 4v13H7zM14 3.5v4h4"/>', pin: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><rect x="12" y="11" width="6.5" height="6" rx="1"/>',
  more: '<path class="dots-more" d="M6 12h.01M12 12h.01M18 12h.01"/>', copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 5.5v-1h-11v11h1"/>', save: '<path d="M12 4v10.5M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/>', note: '<path d="M5 5.5h14v10h-8l-4 3.5v-3.5H5z"/>',
}
export type Icon = keyof typeof PATHS
export const I = ({ n }: { n: Icon }) => <svg className="i" viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: PATHS[n] }} />

/** Pictures are drawn as text, by our own code. */
export const Drawn = ({ svg, className = '' }: { svg: string; className?: string }) => <span className={`drawn ${className}`} dangerouslySetInnerHTML={{ __html: svg }} />
/** In tiny ones the arrows are noise. */
export const CasePicture = ({ one, tiny }: { one: Case; tiny?: boolean }) => <Drawn svg={casePicture(one)} className={tiny ? 'tiny' : ''} />

/** Lines break between moves, never inside one. */
const Each = ({ list }: { list: string[] }) => list.map((move, i) => <Fragment key={i}><span>{move}</span> </Fragment>)
export const Moves = ({ text }: { text: string }) => <Each list={moves(text)} />
export const Scramble = ({ text }: { text: string }) => text.split('\n').map((row, i) => <span className="row" key={i}><Each list={row.match(/\([^)]*\)\s*\/?|\S+/g) ?? []} /></span>)

export type Mood = 'idle' | 'hop' | 'flip' | 'worry' | 'sleep' | 'sorry'
const EYES: Partial<Record<Mood, string>> = { sleep: 'M9 17.5q1.8 1.6 3.6 0M19.4 17.5q1.8 1.6 3.6 0', sorry: 'm9.4 15.5 3 2-3 2M22.6 15.5l-3 2 3 2' }
/** Skip, a sticker that fell off the cube. */
export const Skip = ({ mood = 'idle', colour = 'var(--yellow)', big }: { mood?: Mood; colour?: string; big?: boolean }) => (
  <svg className={big ? 'skip big' : 'skip'} data-mood={mood} viewBox="0 0 32 36" aria-hidden="true">
    <g className="body">
      <path d="M11 29v4.5M21 29v4.5" stroke={colour} strokeWidth="3.4" strokeLinecap="round" />
      <rect x="3" y="5" width="26" height="26" rx="7.5" fill={colour} />
      <path className="eyes" d={EYES[mood] ?? 'M11 15.6v3.8M21 15.6v3.8'} stroke="#1b1b1b" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  </svg>
)
/** Two stickers in place and one skipping over the gap. */
export const Logo = () => (
  <svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="7" fill="#262626" /><rect x="4.5" y="18.5" width="7" height="7" rx="2" fill="#79cf9f" /><rect x="20.5" y="18.5" width="7" height="7" rx="2" fill="#74b8ee" /><g className="hop"><rect x="12.5" y="7.5" width="7" height="7" rx="2" fill="#f0c64a" /></g></svg>
)

export const Press = (props: ComponentProps<'button'>) => <button type="button" {...props} />
/** One of a few. */
export function Seg<T extends string | number>({ label, value, list, onPick }: { label: string; value: T; list: [T, ReactNode][]; onPick: (value: T) => void }) {
  return <div className="seg" role="group" aria-label={label}>{list.map(([id, name]) => <Press key={id} aria-pressed={id === value} onClick={() => onPick(id)}>{name}</Press>)}</div>
}
export const Switch = ({ label, on, onFlip }: { label: string; on: boolean; onFlip: () => void }) => <Press className="switch" role="switch" aria-checked={on} aria-label={label} onClick={onFlip} />
