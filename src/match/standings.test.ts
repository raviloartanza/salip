import { describe, expect, it } from 'vitest'
import {
  addPlayer,
  createMatch,
  removePlayer,
  renamePlayer,
  setRoundCount,
  setScore,
  setWinRule,
} from './match'
import type { Match } from './model'
import { describeFinal, describeStandings, sameSnapshot, takeSnapshot } from './standings'

/** A match of the named players, with the given scores from round 1 on. */
function match(rows: Record<string, (number | null)[]>): Match {
  const [first, second, ...others] = Object.keys(rows)
  let built = createMatch([first, second])
  for (const id of others) built = addPlayer(built, id)
  for (const [id, scores] of Object.entries(rows)) {
    built = renamePlayer(built, id, id)
    scores.forEach((score, index) => (built = setScore(built, id, index + 1, score)))
  }
  return built
}

const standingsOf = (subject: Match) =>
  takeSnapshot(subject, null).standings.map(({ name, total, rank }) => [name, total, rank])

describe('standings', () => {
  it('ranks nobody and keeps the order of adding until the match holds a score', () => {
    expect(standingsOf(match({ Raka: [], Dina: [], Bimo: [] }))).toEqual([
      ['Raka', 0, null],
      ['Dina', 0, null],
      ['Bimo', 0, null],
    ])
  })

  it('ranks the highest total first, an empty score adding nothing', () => {
    expect(standingsOf(match({ Raka: [10, null, 5], Dina: [20, 25], Bimo: [-5] }))).toEqual([
      ['Dina', 45, 1],
      ['Raka', 15, 2],
      ['Bimo', -5, 3],
    ])
  })

  it('ranks the lowest total first under "lowest wins"', () => {
    const subject = setWinRule(match({ Raka: [10], Dina: [20], Bimo: [-5] }), 'lowest')

    expect(standingsOf(subject)).toEqual([
      ['Bimo', -5, 1],
      ['Raka', 10, 2],
      ['Dina', 20, 3],
    ])
  })

  it('shares a rank between equal totals, in the order of adding, and skips the ranks taken', () => {
    expect(standingsOf(match({ Raka: [10], Dina: [30], Bimo: [30], Sari: [5] }))).toEqual([
      ['Dina', 30, 1],
      ['Bimo', 30, 1],
      ['Raka', 10, 3],
      ['Sari', 5, 4],
    ])
  })

  it('ranks a match whose only score is 0', () => {
    expect(standingsOf(match({ Raka: [null], Dina: [0] })).map((row) => row[2])).toEqual([1, 1])
  })

  it('shows "Player N" by the order of adding, wherever the player stands', () => {
    const subject = setScore(createMatch(['a', 'b']), 'b', 1, 9)

    expect(takeSnapshot(subject, null).standings.map((row) => row.name)).toEqual([
      'Player 2',
      'Player 1',
    ])
  })
})

describe('the snapshot', () => {
  it('holds the name, the win rule, the status, and the rounds', () => {
    const subject = match({ Raka: [1, null, 3], Dina: [null, 2] })

    expect(takeSnapshot(subject, null)).toMatchObject({
      version: 1,
      name: 'Untitled match',
      winRule: 'highest',
      status: 'live',
      round: { last: 3, count: 20 },
    })
  })

  it('knows the last round that still holds a score when rounds are removed', () => {
    const subject = match({ Raka: [1, null, 3], Dina: [null, 2] })

    expect(takeSnapshot(setRoundCount(subject, 2), null).round).toEqual({ last: 2, count: 2 })
    expect(takeSnapshot(createMatch(['a', 'b']), null).round).toEqual({ last: 0, count: 20 })
  })

  it('says how far each total moved since the snapshot before', () => {
    const first = takeSnapshot(match({ Raka: [10], Dina: [20] }), null)
    const next = takeSnapshot(match({ Raka: [10, 25], Dina: [20, -5], Bimo: [4] }), first)

    expect(first.standings.map((row) => row.change)).toEqual([0, 0])
    expect(next.standings.map((row) => [row.name, row.change])).toEqual([
      ['Raka', 25],
      ['Dina', -5],
      // A player with no total before has not moved.
      ['Bimo', 0],
    ])
  })

  it('counts two snapshots as the same when only the changes differ', () => {
    const subject = match({ Raka: [10], Dina: [20] })
    const first = takeSnapshot(subject, takeSnapshot(match({ Raka: [], Dina: [] }), null))

    expect(sameSnapshot(first, takeSnapshot(subject, first))).toBe(true)
    expect(sameSnapshot(first, takeSnapshot(setWinRule(subject, 'lowest'), first))).toBe(false)
    expect(sameSnapshot(first, takeSnapshot(removePlayer(subject, 'Raka'), first))).toBe(false)
    expect(sameSnapshot(first, takeSnapshot(setRoundCount(subject, 3), first))).toBe(false)
  })
})

describe('the sentence that announces a settle', () => {
  const sentence = (subject: Match) => describeStandings(takeSnapshot(subject, null))

  it('names the round, the leader, and everyone after', () => {
    const rows = { Raka: [10, 20], Dina: [20, 25], Bimo: [0, 0] }

    expect(sentence(match(rows))).toBe('Round 2. Dina leads with 45. Raka 30. Bimo 0.')
  })

  it('names joint leaders together and writes a negative total with a minus', () => {
    expect(sentence(match({ Raka: [5], Dina: [5], Bimo: [-3] }))).toBe(
      'Round 1. Raka and Dina lead with 5. Bimo −3.',
    )
    expect(sentence(match({ Raka: [5], Dina: [5], Bimo: [5] }))).toBe(
      'Round 1. Raka, Dina, and Bimo lead with 5.',
    )
  })

  it('says nothing before the first score', () => {
    expect(sentence(createMatch(['a', 'b']))).toBe('')
  })
})

describe('the sentence that announces the end', () => {
  const sentence = (subject: Match) => describeFinal(takeSnapshot(subject, null))

  it('names the champion and everyone after', () => {
    expect(sentence(match({ Raka: [130], Dina: [145], Bimo: [98] }))).toBe(
      'Final. Dina wins with 145. Raka 130. Bimo 98.',
    )
  })

  it('names joint champions together', () => {
    expect(sentence(match({ Dina: [145], Raka: [145] }))).toBe('Final. Dina and Raka win with 145.')
    expect(sentence(match({ Dina: [-2], Raka: [-2], Bimo: [-2], Sari: [-9] }))).toBe(
      'Final. Dina, Raka, and Bimo win with −2. Sari −9.',
    )
  })

  it('names the lowest total under that win rule', () => {
    const lowest = setWinRule(match({ Raka: [130], Dina: [145] }), 'lowest')

    expect(sentence(lowest)).toBe('Final. Raka wins with 130. Dina 145.')
  })

  it('says nothing without a score', () => {
    expect(sentence(createMatch(['a', 'b']))).toBe('')
  })
})
