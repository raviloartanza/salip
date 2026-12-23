import { describe, expect, it } from 'vitest'
import { behind, changes, finaleOrder, settled, viewOf } from './lanes'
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
  const third = snapshotOf({ Raka: [10, 1, 30], Dina: [5, 20, 0] })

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

describe('when a finale plays', () => {
  const rows = { Raka: [10], Dina: [5] }
  const live = snapshotOf(rows)
  const ended = snapshotOf(rows, { status: 'ended' })

  it('plays when the view saw the match go from live to ended', () => {
    expect(viewOf(live, ended)).toEqual({ play: 'finale' })
  })

  it('plays also when scores settled in the same step', () => {
    const behind = snapshotOf({ Raka: [1], Dina: [5] })

    expect(viewOf(behind, ended)).toEqual({ play: 'finale' })
  })

  it('does not play for a view that first sees the match ended, which gets the last picture', () => {
    expect(viewOf(null, ended)).toEqual({ play: 'nothing' })
  })

  it('does not play again for a view that has seen the end', () => {
    expect(viewOf(ended, snapshotOf(rows, { status: 'ended' }))).toEqual({ play: 'nothing' })
  })

  it('plays no finale in reverse when the match is reopened', () => {
    expect(viewOf(ended, live)).toEqual({ play: 'reopen' })
  })

  it('plays Grid start when another match has taken its place, ended or not', () => {
    const next = snapshotOf({ Bimo: [], Sari: [] })

    expect(viewOf(ended, next)).toEqual({ play: 'grid-start' })
    expect(viewOf(live, next)).toEqual({ play: 'grid-start' })
  })

  it('shows the last picture of an ended match that takes its place, with no finale', () => {
    const imported = snapshotOf({ Bimo: [1], Sari: [2] }, { status: 'ended' })

    expect(viewOf(live, imported)).toEqual({ play: 'replaced' })
    expect(viewOf(ended, imported)).toEqual({ play: 'replaced' })
  })
})

describe('the order in which players leave in the finale', () => {
  const order = (rows: Record<string, number[]>) =>
    finaleOrder(snapshotOf(rows, { status: 'ended' }).standings)

  it('goes from the last rank up, and keeps the runner-up for after the hold', () => {
    expect(order({ Raka: [4], Dina: [1], Bimo: [3], Sari: [2] })).toEqual({
      early: [['Dina'], ['Sari']],
      last: ['Bimo'],
    })
  })

  it('sends players of one rank off together', () => {
    expect(order({ Raka: [9], Dina: [5], Bimo: [1], Sari: [5], Tono: [1] })).toEqual({
      early: [['Bimo', 'Tono']],
      last: ['Dina', 'Sari'],
    })
  })

  it('holds the joint champions alone, after all others have left', () => {
    expect(order({ Raka: [9], Dina: [9], Bimo: [1], Sari: [5] })).toEqual({
      early: [['Bimo'], ['Sari']],
      last: [],
    })
  })

  it.each([
    ['a match of one player', { Raka: [1] }],
    ['a tie of everyone', { Raka: [1], Dina: [1], Bimo: [1] }],
  ])('sends nobody off in %s', (_, rows) => {
    expect(order(rows)).toEqual({ early: [], last: [] })
  })

  it('of two players, holds both and then sends the second off', () => {
    expect(order({ Raka: [1], Dina: [2] })).toEqual({ early: [], last: ['Raka'] })
  })
})

describe('whether scores settled between two snapshots', () => {
  const before = snapshotOf({ Raka: [], Dina: [] })

  it('did when a total moved, or when a first score of 0 gave ranks', () => {
    expect(settled(before, snapshotOf({ Raka: [3], Dina: [] }))).toBe(true)
    expect(settled(before, snapshotOf({ Raka: [0], Dina: [] }))).toBe(true)
  })

  it('did not when only a name, the players, or the win rule changed', () => {
    const scored = snapshotOf({ Raka: [3], Dina: [1] })
    const renamed = { ...scored, standings: scored.standings.map((row) => ({ ...row, name: 'x' })) }

    expect(settled(scored, renamed)).toBe(false)
    expect(settled(scored, snapshotOf({ Raka: [3], Dina: [1] }, { winRule: 'lowest' }))).toBe(false)
    expect(settled(scored, snapshotOf({ Raka: [3], Dina: [1], Bimo: [] }))).toBe(false)
  })
})
