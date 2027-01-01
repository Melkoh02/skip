import { describe, expect, it, vi } from 'vitest'

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} })
vi.stubGlobal('window', { addEventListener: () => {} })
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {} }))
const { near, readTime, search } = await import('./search')

it.each([['12.34', 12340], ['1234', 12340], ['9.5', 9500], ['12,34', 12340], ['1:02.30', 62300], ['10234', 62340], ['12', null], ['t perm', null], ['', null]])('reads %s as a time', (text, ms) => expect(readTime(text)).toBe(ms))
it('forgives one slip, in longer words only', () => {
  expect(near('inspction', 'inspection')).toBe(true)
  expect(near('meagminx', 'megaminx')).toBe(true)
  expect(near('jb', 'ja')).toBe(false)
  expect(near('scramble', 'sessions')).toBe(false)
})
describe('the bar', () => {
  it.each([
    ['t perm', 'T perm'], ['tperm', 'T perm'], ['sune', 'Sune'], ['4x4', '4×4'], ['oh', 'One-handed'], ['ao12', 'ao12'], ['3bld', '3×3 blind'], ['cross', 'Cross colour'], ['copy ao5', 'Copy ao5'], ['copy scramble', 'Copy the scramble'], ['hide everything', 'Hide everything'], ['settings', 'Settings'], ['mouse', 'Start with the mouse'], ['cstimer', 'Bring in your solves'], ['solvearena', 'Bring in your solves'],
    ["R U R' U' R' F R2 U' R' U' R U R' F'", 'T perm'],
  ])('finds %s', (text, name) => expect(search(text)[0].name).toBe(name))
  it('adds a typed time', () => expect(search('12.34')[0].name).toBe('Add 12.34'))
})
