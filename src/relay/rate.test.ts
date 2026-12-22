import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { rateLimiter } from './rate'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const calls = (allow: (key: string) => boolean, key: string, count: number) =>
  Array.from({ length: count }, () => allow(key))

describe('a rate limit', () => {
  it('lets a key through so often within the window, each key on its own', () => {
    const allow = rateLimiter({ count: 3, windowMs: 1000 }, 100)

    expect(calls(allow, 'a', 4)).toEqual([true, true, true, false])
    expect(allow('b')).toBe(true)
  })

  it('frees a place exactly one window after the call that took it', () => {
    const allow = rateLimiter({ count: 2, windowMs: 1000 }, 100)
    allow('a')
    vi.advanceTimersByTime(600)
    allow('a')

    vi.advanceTimersByTime(399)
    expect(allow('a')).toBe(false)
    vi.advanceTimersByTime(1)
    expect(calls(allow, 'a', 2)).toEqual([true, false])
  })

  it('does not count a refused call', () => {
    const allow = rateLimiter({ count: 1, windowMs: 1000 }, 100)
    allow('a')
    for (let i = 0; i < 50; i++) {
      vi.advanceTimersByTime(10)
      allow('a')
    }
    vi.advanceTimersByTime(500)

    expect(allow('a')).toBe(true)
  })

  it('forgets the key unused for the longest when it holds as many as it may', () => {
    const allow = rateLimiter({ count: 1, windowMs: 1000 }, 2)
    allow('a')
    allow('b')
    allow('c')

    expect(allow('b')).toBe(false)
    expect(allow('c')).toBe(false)
    expect(allow('a')).toBe(true)
  })
})
