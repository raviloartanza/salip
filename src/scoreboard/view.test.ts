import { describe, expect, it } from 'vitest'
import { settled, viewOf } from './view'
import { snapshotOf } from './testing'

describe('what a view of the Scoreboard plays', () => {
  const first = snapshotOf({ Raka: [10], Dina: [5] })
  const third = snapshotOf({ Raka: [10, 1, 30], Dina: [5, 20, 0] })

  it('has its columns rise when nothing was shown yet', () => {
    expect(viewOf(null, first)).toEqual({ play: 'rise' })
  })

  it('plays nothing when it showed this already', () => {
    expect(viewOf(first, first)).toEqual({ play: 'nothing' })
    // The same standings, taken again.
    expect(viewOf(first, snapshotOf({ Raka: [10], Dina: [5] }))).toEqual({ play: 'nothing' })
  })

  it('plays from the snapshot it last showed, however many settles lie between', () => {
    expect(viewOf(first, third)).toEqual({ play: 'settle', from: first })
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
    expect(viewOf(snapshotOf({ Raka: [1], Dina: [5] }), ended)).toEqual({ play: 'finale' })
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

  it('has the columns rise when another match has taken its place, ended or not', () => {
    const next = snapshotOf({ Bimo: [], Sari: [] })

    expect(viewOf(ended, next)).toEqual({ play: 'rise' })
    expect(viewOf(live, next)).toEqual({ play: 'rise' })
  })

  it('shows the last picture of an ended match that takes its place, with no finale', () => {
    const imported = snapshotOf({ Bimo: [1], Sari: [2] }, { status: 'ended' })

    expect(viewOf(live, imported)).toEqual({ play: 'replaced' })
    expect(viewOf(ended, imported)).toEqual({ play: 'replaced' })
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
