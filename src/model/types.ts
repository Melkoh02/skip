export type Penalty = '' | '+2' | 'dnf'
/** One solve. `t` is when it was last changed: the later change wins, wherever it was made. */
export type Solve = {
  id: string
  /** The session it belongs to, or `train:` and a training set. */
  s: string
  at: number
  ms: number
  p: Penalty
  scr: string
  /** The colour the cross was made on. */
  cross?: string
  note?: string
  /** The case it trained, such as `PLL T`. */
  c?: string
  gone?: true
  t: number
}
/** Solves are kept 250 at a time. Only the device that started a block writes in it. */
export type Block = { id: string; device: string; solves: Solve[] }
/** What one device changed about the solves in another device's block. */
export type Edits = { id: string; device: string; block: string; solves: Solve[] }
export type Session = { id: string; event: string; name: string; order: number }
/** `cases` says for each case when it was put in, or taken out when negative. */
export type TrainingSet = { id: string; name: string; set: SetName; cases: Record<string, number>; order: number }
export type Check = { at: number; ms: number }
export type CaseInfo = { id: string; state: 0 | 1 | 2; mine?: string; checks: Check[] }
export type Option = { id: string; value: string | number | boolean }

export type Items = { blocks: Block; edits: Edits; sessions: Session; sets: TrainingSet; cases: CaseInfo; options: Option }
export type Kind = keyof Items
export type Item = Items[Kind]
export const KINDS: Kind[] = ['blocks', 'edits', 'sessions', 'sets', 'cases', 'options']
/** A row that changed. Without an item it was deleted. */
export type Change = { [K in Kind]: { kind: K; id: string; item: Items[K] | null } }[Kind]

export type SetName = 'PLL' | 'OLL' | 'F2L'
export type Case = { key: string; set: SetName; id: string; name: string; short: string; group: string; alg: string; /** How often it comes up in a solve. */ odds: number; also: string }

export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) => (n % 36).toString(36)).join('')
