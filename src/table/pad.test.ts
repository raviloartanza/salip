import { describe, expect, it } from 'vitest'
import { press, type PadKey } from './pad'

const type = (text: string, ...keys: PadKey[]) =>
  keys.reduce(press, { text, fresh: true, signed: false }).text

describe('the score pad on a score just reached', () => {
  it('replaces the score with the digits, as a selected field does', () => {
    expect(type('10', '2', '5')).toBe('25')
    expect(type('-10', '7')).toBe('7')
  })

  it('takes "±" before the digits', () => {
    expect(type('', 'sign', '4', '0')).toBe('-40')
    expect(type('10', 'sign', '7')).toBe('-7')
    expect(type('-10', 'sign', '7')).toBe('7')
  })

  it('takes "±" after the digits', () => {
    expect(type('', '4', '0', 'sign')).toBe('-40')
    expect(type('', '4', 'sign', '0')).toBe('-40')
    expect(type('12', 'sign')).toBe('-12')
    expect(type('12', 'sign', 'sign')).toBe('12')
    expect(type('', 'sign', 'sign')).toBe('')
  })

  it('clears the score with delete, and then takes one digit off at a time', () => {
    expect(type('123', 'delete')).toBe('')
    expect(type('', '1', '2', '3', 'delete')).toBe('12')
    expect(type('-5', 'sign', 'delete')).toBe('')
  })

  // A score at rest is shown with the minus sign, which the pad then starts from.
  it('reads the minus sign of a score that is shown', () => {
    expect(type('−10', 'sign', '7')).toBe('7')
    expect(type('−12', 'sign')).toBe('12')
  })

  it('writes no leading zero', () => {
    expect(type('', '0', '5')).toBe('5')
    expect(type('', 'sign', '0', '5')).toBe('-5')
    expect(type('', '1', '0', '0')).toBe('100')
  })
})
