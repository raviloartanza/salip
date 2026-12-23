import { describe, expect, it } from 'vitest'
import { newMatch, setWinRule } from '@/match/match'
import type { Snapshot } from '@/match/model'
import { takeSnapshot } from '@/match/standings'
import { matchOf, snapshotOf } from '@/scoreboard/testing'
import { planSettle } from './plan'

type Rows = Record<string, (number | null)[]>
/** The tokens of DESIGN.md, Motion. */
const TIMES = { step: 0.3, travel: 0.6 }
const plan = (before: Snapshot, after: Snapshot, reshaped = false) =>
  planSettle(before, after, { ...TIMES, reshaped })
const settle = (before: Rows, after: Rows) => plan(snapshotOf(before), snapshotOf(after))

/** The longest a settle may last, in seconds (DESIGN.md, Motion). */
const LIMIT = 1.8

const EIGHT: Rows = {
  Dina: [80],
  Raka: [70],
  Bimo: [60],
  Sari: [50],
  Tono: [40],
  Wulan: [30],
  Agus: [20],
  Maya: [10],
}

describe('the plan of a settle', () => {
  it('rolls the totals, then lets the climber pass, then moves the accent', () => {
    const played = settle({ Raka: [20], Dina: [10] }, { Raka: [20], Dina: [30] })

    expect(played.rolled).toEqual(['Dina'])
    expect(played.climbers.map((c) => c.id)).toEqual(['Dina'])
    expect(played.roll).toEqual({ at: 0, duration: 0.5 })
    expect(played.pass!.at).toBe(0.5)
    expect(played.pass!.duration).toBeCloseTo(0.6)
    // With the last third of the pass.
    expect(played.take!.at).toBeCloseTo(0.9)
    expect(played.take!.duration).toBe(0.6)
    expect(played.blocks).toEqual([{ from: 'Raka', to: 'Dina' }])
    expect(played.duration).toBeCloseTo(1.5)
  })

  it('starts the longest climb first', () => {
    const played = settle(EIGHT, { ...EIGHT, Maya: [100], Agus: [65] })

    expect(played.climbers.map((c) => c.id)).toEqual(['Maya', 'Agus'])
    expect(played.climbers[0].delay).toBe(0)
    expect(played.climbers[1].delay).toBeGreaterThan(0)
  })

  it.each([
    ['every player climbs', Object.fromEntries(Object.entries(EIGHT).map(([n, [s]]) => [n, [-s!]]))],
    ['the last takes the lead', { ...EIGHT, Maya: [100] }],
    ['four climb at once', { ...EIGHT, Tono: [101], Wulan: [102], Agus: [103], Maya: [104] }],
  ])(`lasts at most ${LIMIT} seconds when %s`, (_, after) => {
    const played = settle(EIGHT, after)

    expect(played.duration).toBeLessThanOrEqual(LIMIT)
    const delays = played.climbers.map((c) => c.delay)
    expect(delays).toEqual([...delays].sort((a, b) => a - b))
    for (const beat of [played.roll, played.pass, played.take]) {
      if (beat) expect(beat.at + beat.duration).toBeLessThanOrEqual(played.duration + 1e-9)
    }
  })

  it('splits the accent off for a second leader, and merges it when joint leaders part', () => {
    const alone = { Raka: [20], Dina: [10], Bimo: [5] }
    const joint = { Raka: [20], Dina: [20], Bimo: [5] }

    expect(settle(alone, joint).blocks).toEqual([{ from: 'Raka', to: 'Dina' }])
    expect(settle(joint, alone).blocks).toEqual([{ from: 'Dina', to: 'Raka' }])
  })

  it('brings the accent in from the left edge at the first score, and rolls the ranks in', () => {
    const played = settle({ Raka: [], Dina: [] }, { Raka: [], Dina: [4] })

    expect(played.blocks).toEqual([{ from: null, to: 'Dina' }])
    expect(played.ranked).toEqual(['Dina', 'Raka'])
  })

  it('moves no total at a change of the win rule, and passes at once', () => {
    const match = matchOf({ Raka: [30], Dina: [20], Bimo: [10] })
    const played = plan(takeSnapshot(match), takeSnapshot(setWinRule(match, 'lowest')))

    expect(played.rolled).toEqual([])
    expect(played.roll).toBeNull()
    expect(played.pass!.at).toBe(0)
    expect(played.climbers.map((c) => c.id)).toEqual(['Bimo'])
    expect(played.blocks).toEqual([{ from: 'Raka', to: 'Bimo' }])
  })

  it('closes and opens a column in the time of a step when nobody passes', () => {
    const played = settle({ Raka: [30], Dina: [20], Bimo: [10] }, { Raka: [30], Dina: [20] })

    expect(played.left).toEqual(['Bimo'])
    expect(played.pass).toEqual({ at: 0, duration: 0.3 })
    expect(played.duration).toBeLessThanOrEqual(LIMIT)
  })

  it('names who came, and takes the accent of a leader who left to whoever has it now', () => {
    const played = settle({ Raka: [30], Dina: [20] }, { Dina: [20], Bimo: [] })

    expect(played.joined).toEqual(['Bimo'])
    expect(played.left).toEqual(['Raka'])
    expect(played.blocks).toEqual([{ from: 'Raka', to: 'Dina' }])
  })

  it('rolls a new name in, and nothing else moves', () => {
    const match = matchOf({ Raka: [30], Dina: [20] })
    const renamed = {
      ...match,
      players: match.players.map((p) => (p.id === 'Dina' ? { ...p, name: 'Din' } : p)),
    }
    const played = plan(takeSnapshot(match), takeSnapshot(renamed))

    expect(played.renamed).toEqual(['Dina'])
    expect([played.roll, played.pass, played.climbers, played.blocks]).toEqual([null, null, [], []])
    expect(played.take!.at).toBe(0)
  })

  it('takes columns to their new sizes when only those differ', () => {
    const before = snapshotOf({ Raka: [99], Dina: [98] })
    const after = snapshotOf({ Raka: [100], Dina: [99] })

    expect(plan(before, after).take).toBeNull()
    expect(plan(before, after, true).take).toEqual({ at: 0.5, duration: 0.6 })
  })

  it('has nothing to move for a snapshot of another match', () => {
    const match = matchOf({ Raka: [30], Dina: [20] })
    let next = 0
    const other = newMatch(match, () => `new-${next++}`, null)

    const played = plan(takeSnapshot(match), takeSnapshot(other))

    expect(played.climbers).toEqual([])
    expect(played.left).toEqual(['Raka', 'Dina'])
  })
})
