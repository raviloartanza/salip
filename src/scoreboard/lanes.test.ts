import { describe, expect, it } from 'vitest'
import { behind, changes, roundLabel, viewOf } from './lanes'
import { snapshotOf } from './testing'

/** How far behind the leader each lane is, from 0 (level) to 1 (last), by name. */
const gaps = (...args: Parameters<typeof snapshotOf>) => {
  const { standings } = snapshotOf(...args)
  const found = behind(standings)
  return standings.map((row, index) => [row.name, found[index]])
}

describe('how far behind the leader a lane is', () => {
  it('runs from the leader to the last in proportion to the totals', () => {
    expect(gaps({ Raka: [60], Dina: [100], Bimo: [0] })).toEqual([
      ['Dina', 0],
      ['Raka', 0.4],
      ['Bimo', 1],
    ])
  })

  it('counts from the lowest total under "lowest wins"', () => {
    expect(gaps({ Raka: [10], Dina: [20], Bimo: [-5] }, { winRule: 'lowest' })).toEqual([
      ['Bimo', 0],
      ['Raka', 0.6],
      ['Dina', 1],
    ])
  })

  it('works on totals below zero', () => {
    expect(gaps({ Raka: [-30], Dina: [-10], Bimo: [-50] })).toEqual([
      ['Dina', 0],
      ['Raka', 0.5],
      ['Bimo', 1],
    ])
  })

  it('keeps level leaders level', () => {
    expect(gaps({ Raka: [50], Dina: [0], Bimo: [50] })).toEqual([
      ['Raka', 0],
      ['Bimo', 0],
      ['Dina', 1],
    ])
  })

  it.each([
    ['everyone is equal', { Raka: [7], Dina: [7] }],
    ['there is no score yet', { Raka: [], Dina: [] }],
    ['there is one player', { Raka: [12] }],
  ])('draws every lane whole when %s', (_, rows) => {
    expect(gaps(rows).map(([, gap]) => gap)).toEqual(Object.keys(rows).map(() => 0))
  })
})

describe('what a view of the Scoreboard plays', () => {
  const first = snapshotOf({ Raka: [10], Dina: [5] })
  const second = snapshotOf({ Raka: [10, 1], Dina: [5, 20] }, {}, first)
  const third = snapshotOf({ Raka: [10, 1, 30], Dina: [5, 20, 0] }, {}, second)

  it('plays Grid start when nothing was shown yet', () => {
    expect(viewOf(null, first)).toEqual({ play: 'grid-start' })
  })

  it('plays nothing when it showed this already', () => {
    expect(viewOf(first, first)).toEqual({ play: 'nothing' })
    // The same standings, taken again.
    expect(viewOf(first, snapshotOf({ Raka: [10], Dina: [5] }))).toEqual({ play: 'nothing' })
  })

  it('plays from the snapshot it last showed, however many settles lie between', () => {
    expect(viewOf(first, third)).toEqual({ play: 'settle', from: first })
  })

  it('counts each change from the totals last shown, not from the last settle', () => {
    // Raka 10 to 41, Dina 5 to 25; the last settle alone moved Raka by 30 and Dina by 0.
    expect(changes(first, third)).toEqual(
      new Map([
        ['Raka', 31],
        ['Dina', 20],
      ]),
    )
  })

  it('counts no change for a player it never showed, or whose total did not move', () => {
    const joined = snapshotOf({ Raka: [10], Dina: [5], Bimo: [8] })
    expect(changes(first, joined)).toEqual(new Map())
  })
})

describe('the round in the header', () => {
  it.each([
    [{ last: 7, count: 20 }, 'Round 07/20'],
    [{ last: 0, count: 5 }, 'Round 00/05'],
    [{ last: 7, count: 100 }, 'Round 007/100'],
  ])('writes %o as %s', (round, label) => {
    expect(roundLabel(round)).toBe(label)
  })
})
