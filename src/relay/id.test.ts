import { describe, expect, it } from 'vitest'
import { idOf, SHARE_ID } from './id'

describe('the identifier of a share', () => {
  it('writes the first 50 bits of a hash as 10 characters, five bits each', () => {
    // 00000 00001 00010 00011 00100 00101 00110 00111 01000 01001, then bits that are not used.
    const hash = Uint8Array.from([0x00, 0x44, 0x32, 0x14, 0xc7, 0x42, 0x7f, 0xff])

    expect(idOf(hash)).toBe('0123456789')
  })

  it('uses no letter that reads like another: i, l, o, and u', () => {
    expect(idOf(new Uint8Array(7).fill(0xff))).toBe('zzzzzzzzzz')
    const seen = new Set<string>()
    for (let value = 0; value < 32; value++) seen.add(idOf(Uint8Array.from([value << 3, 0, 0, 0, 0, 0, 0]))[0])

    expect([...seen].join('')).toBe('0123456789abcdefghjkmnpqrstvwxyz')
    expect([...seen].every((character) => SHARE_ID.test(character.repeat(10)))).toBe(true)
    for (const refused of ['i', 'l', 'o', 'u', 'A', '-']) {
      expect(SHARE_ID.test(refused.repeat(10))).toBe(false)
    }
  })
})
