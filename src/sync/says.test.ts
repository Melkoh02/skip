import { expect, it } from 'vitest'
import { Book } from '../model/book'
import { shelf } from '../store'
import { newest, saysSync } from './says'

const solve = (id: string, s: string, at: number) => ({ id, s, at, ms: 9480, p: '' as const, scr: '', t: 1 })

it('says what syncing is doing', () => {
  const at = { first: false, sent: null }
  shelf.book = new Book('a')
  expect(saysSync({ ...at, sync: 'synced' })).toContain('in your account')
  expect(saysSync({ ...at, sync: 'syncing' })).toBe('Syncing.')
  expect(saysSync({ ...at, sync: 'syncing', sent: 0.456 })).toBe('Sending your solves, 46% done.')
  expect(saysSync({ ...at, sync: 'waiting' }, false)).toContain('No internet')
  // There is internet, so that isn't what is wrong.
  expect(saysSync({ ...at, sync: 'waiting' }, true)).toContain('doesn’t answer')
  expect(saysSync({ ...at, sync: 'syncing', first: true })).toBe('Getting your solves.')
  shelf.book.write(Array.from({ length: 1200 }, (_, i) => solve(`s${i}`, '333', i)))
  expect(saysSync({ ...at, sync: 'syncing', first: true })).toBe('Getting your solves, 1,200 so far.')
})
it('finds the newest solve of all sessions, but not of training', () => {
  shelf.book = new Book('a')
  expect(newest()).toBeNull()
  shelf.book.write([solve('a', '333', 10), solve('b', '222', 30), solve('c', 'train:PLL', 50)])
  expect(newest()?.solve.id).toBe('b')
  expect(newest()?.text).toContain('2×2')
})
