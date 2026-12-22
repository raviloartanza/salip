import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { bezierOf, crossingStarts, secondsOf, settleSchedule } from './timing'

/** The durations as the stylesheet defines them, the one place they are written. */
const styles = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8')
const duration = (name: string) =>
  secondsOf(styles.match(new RegExp(`--transition-duration-${name}: ([^;]+);`))![1])
const tokens = { surge: duration('surge'), cut: duration('cut') }

describe('the settle sequence', () => {
  it('starts the lanes 40 ms apart, from the last rank up', () => {
    // Given in the order they are drawn, the first rank first.
    expect(crossingStarts(4)).toEqual([0.12, 0.08, 0.04, 0])
  })

  it.each([1, 2, 6, 16])('lasts at most 1.8 s with %i lanes and a new leader', (count) => {
    expect(settleSchedule(count, true, tokens).end).toBeLessThanOrEqual(1.8)
  })

  it('opens the new leader after the crossing, the wipe and the opening overlapping by half', () => {
    const { crossed, wipe, open, end } = settleSchedule(16, true, tokens)

    expect(crossed).toBeCloseTo(15 * 0.04 + 0.62)
    expect(wipe).toBeCloseTo(crossed)
    expect(open).toBeCloseTo(wipe + 0.32 / 2)
    expect(end).toBeCloseTo(open + 0.4)
  })

  it('ends with the crossing when the leader stays', () => {
    expect(settleSchedule(6, false, tokens).end).toBeCloseTo(5 * 0.04 + 0.62)
  })
})

describe('the motion tokens, as the browser reports them', () => {
  it.each([
    ['320ms', 0.32],
    ['.62s', 0.62],
    [' 120ms ', 0.12],
  ])('reads %j as seconds', (written, seconds) => {
    expect(secondsOf(written)).toBe(seconds)
  })

  it.each(['cubic-bezier(0.7, 0, 0.1, 1)', ' cubic-bezier(.7,0,.1,1)'])(
    'reads the curve of %j',
    (written) => {
      expect(bezierOf(written)).toEqual([0.7, 0, 0.1, 1])
    },
  )
})
