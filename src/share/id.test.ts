import { describe, expect, it } from 'vitest'
import { formatShareId, newKey, parseShareId, shareIdOf } from './id'

describe('the operator key', () => {
  it('is 32 random bytes, written in hex', () => {
    const keys = Array.from({ length: 20 }, newKey)

    for (const key of keys) expect(key).toMatch(/^[0-9a-f]{64}$/)
    expect(new Set(keys).size).toBe(20)
  })

  it('produces the identifier of its share from the SHA-256 hash of its bytes', async () => {
    await expect(shareIdOf('0'.repeat(64))).resolves.toBe('csm7nbfrca')
    await expect(
      shareIdOf('000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f'),
    ).resolves.toBe('cc6wtab6rg')
  })
})

describe('the identifier in a link', () => {
  it('is shown as two groups of five', () => {
    expect(formatShareId('csm7nbfrca')).toBe('csm7n-bfrca')
  })

  it.each(['csm7n-bfrca', 'csm7nbfrca', 'CSM7N-BFRCA', ' csm7n-bfrca '])('reads %j', (text) => {
    expect(parseShareId(text)).toBe('csm7nbfrca')
  })

  it.each(['', 'csm7n', 'csm7n-bfrc', 'csm7n-bfrcaa', 'csm7-nbfrca', 'csm7n--bfrca', 'csm7n-bfrco'])(
    'refuses %j',
    (text) => {
      expect(parseShareId(text)).toBeNull()
    },
  )
})
