import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  bezierOf,
  crossingStarts,
  finaleSchedule,
  HOLD,
  secondsOf,
  settleSchedule,
} from './timing'

/** The durations as the stylesheet defines them, the one place they are written. */
const styles = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8')
const duration = (name: string) =>
  secondsOf(styles.split(`--transition-duration-${name}: `)[1]!.split(';')[0]!)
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

describe('the finale', () => {
  /** A match of players of one rank each: all but two leave before the hold, the runner-up after. */
  const of = (players: number) =>
    finaleSchedule(Math.max(0, players - 2), players > 1, tokens)

  it('takes 4 s with 6 players', () => {
    expect(of(6).end).toBeCloseTo(4, 1)
  })

  it.each([1, 2, 6, 16])('never lasts longer than 7 s, with %i players', (players) => {
    expect(of(players).end).toBeLessThanOrEqual(7)
  })

  it('strikes faster and faster', () => {
    const { strikes } = of(16)
    const gaps = strikes.slice(1).map(({ at }, i) => at - strikes[i].at)

    expect(strikes).toHaveLength(14)
    gaps.slice(1).forEach((gap, i) => expect(gap).toBeLessThanOrEqual(gaps[i]))
    expect(gaps.at(-1)).toBeLessThan(gaps[0] / 3)
  })

  it('holds for 700 ms after the last lane before the last two has left', () => {
    const { strikes, runnerUp, grow } = of(6)
    const left = strikes.at(-1)!

    expect(HOLD).toBe(0.7)
    expect(runnerUp!.at - (left.falls + left.fall)).toBeCloseTo(HOLD)
    expect(grow).toBeGreaterThan(runnerUp!.at)
  })

  it('holds and then grows where nobody has to leave', () => {
    const { strikes, runnerUp, grow } = of(1)

    expect(strikes).toEqual([])
    expect(runnerUp).toBeNull()
    expect(grow).toBeGreaterThanOrEqual(HOLD)
  })

  it('brings the standings in as the champion arrives, and ends with them and the total', () => {
    const { grow, standings, total, end } = of(16)

    expect(total).toBeGreaterThanOrEqual(grow)
    expect(standings).toBeGreaterThan(grow)
    expect(end).toBeGreaterThan(standings)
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
