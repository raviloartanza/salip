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
const ids = (moves: { id: string }[]) => moves.map((move) => move.id)
const starts = (moves: { id: string; at: number }[]) =>
  Object.fromEntries(moves.map((move) => [move.id, Math.round(move.at * 1000) / 1000]))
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
  it('rolls the totals, and sends the climber off before they rest', () => {
    const played = settle({ Raka: [20], Dina: [10] }, { Raka: [20], Dina: [30] })

    expect(played.rolled).toEqual(['Dina'])
    expect(played.roll).toEqual({ at: 0, duration: 0.5 })
    expect(played.climbers).toEqual([{ id: 'Dina', at: 0.25, from: 1, to: 0 }])
    expect(played.pushed).toEqual([{ id: 'Raka', at: 0.25, from: 0, to: 1 }])
    expect(played.pass).toEqual({ at: 0.25, duration: 0.6 })
    // The accent stays on its block: it is the climber who takes it, with the last third of the
    // pass, and for a step.
    expect([played.fill, played.shape]).toEqual([null, null])
    expect(played.duration).toBeCloseTo(0.95)
  })

  it('starts the longest climb first, one shortly after another', () => {
    const played = settle(EIGHT, { ...EIGHT, Maya: [100], Agus: [65] })

    expect(ids(played.climbers)).toEqual(['Maya', 'Agus'])
    expect(starts(played.climbers)).toEqual({ Maya: 0.25, Agus: 0.31 })
  })

  it('pushes the players in a wave, as the climber reaches one after another', () => {
    const played = settle(EIGHT, { ...EIGHT, Maya: [100] })

    expect(starts(played.pushed)).toEqual({
      Agus: 0.25,
      Wulan: 0.29,
      Tono: 0.33,
      Sari: 0.37,
      Bimo: 0.41,
      Raka: 0.45,
      Dina: 0.49,
    })
    expect(played.pushed.every((move) => move.to === move.from + 1)).toBe(true)
  })

  it.each([
    ['every player climbs', Object.fromEntries(Object.entries(EIGHT).map(([n, [s]]) => [n, [-s!]]))],
    ['the last takes the lead', { ...EIGHT, Maya: [100] }],
    ['four climb at once', { ...EIGHT, Tono: [101], Wulan: [102], Agus: [103], Maya: [104] }],
  ])(`lasts at most ${LIMIT} seconds when %s`, (_, after) => {
    const played = settle(EIGHT, after)

    expect(played.duration).toBeLessThanOrEqual(LIMIT)
    for (const move of played.climbers) expect(move.at + TIMES.travel).toBeLessThanOrEqual(played.duration + 1e-9)
    for (const move of played.pushed) expect(move.at + TIMES.step).toBeLessThanOrEqual(played.duration + 1e-9)
  })

  it('rolls the ranks in at the first score, and moves nobody who keeps a place', () => {
    const played = settle({ Raka: [], Dina: [] }, { Raka: [4], Dina: [] })

    expect(played.ranked).toEqual(['Raka', 'Dina'])
    expect([played.climbers, played.pushed, played.pass]).toEqual([[], [], null])
    expect(played.fill).toBe(0.25)
  })

  it('moves no total at a change of the win rule, and passes at once', () => {
    const match = matchOf({ Raka: [30], Dina: [20], Bimo: [10] })
    const played = plan(takeSnapshot(match), takeSnapshot(setWinRule(match, 'lowest')))

    expect(played.rolled).toEqual([])
    expect(played.roll).toBeNull()
    expect(played.pass!.at).toBe(0)
    expect(ids(played.climbers)).toEqual(['Bimo'])
    // Dina keeps the middle block.
    expect(ids(played.pushed)).toEqual(['Raka'])
  })

  it('closes a block in the time of a step, and nobody climbs', () => {
    const played = settle({ Raka: [30], Dina: [20], Bimo: [10] }, { Raka: [30], Dina: [20] })

    expect(played.left).toEqual(['Bimo'])
    expect(played.pass).toEqual({ at: 0, duration: 0.3 })
    expect([played.climbers, played.pushed]).toEqual([[], []])
    expect(played.duration).toBeLessThanOrEqual(LIMIT)
  })

  it('names who came and who went', () => {
    const played = settle({ Raka: [30], Dina: [20] }, { Dina: [20], Bimo: [] })

    expect(played.joined).toEqual(['Bimo'])
    expect(played.left).toEqual(['Raka'])
  })

  it('rolls a new name in, and nothing else moves', () => {
    const match = matchOf({ Raka: [30], Dina: [20] })
    const renamed = {
      ...match,
      players: match.players.map((p) => (p.id === 'Dina' ? { ...p, name: 'Din' } : p)),
    }
    const played = plan(takeSnapshot(match), takeSnapshot(renamed))

    expect(played.renamed).toEqual(['Dina'])
    expect([played.roll, played.pass, played.climbers, played.fill]).toEqual([null, null, [], null])
    expect(played.shape).toEqual({ at: 0, duration: 0.3 })
  })

  it('takes the lines to their new size while the totals roll', () => {
    const before = snapshotOf({ Raka: [99], Dina: [98] })
    const after = snapshotOf({ Raka: [100], Dina: [99] })

    expect(plan(before, after).shape).toBeNull()
    expect(plan(before, after, true).shape).toEqual({ at: 0.25, duration: 0.3 })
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
