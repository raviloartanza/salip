import { describe, expect, it } from 'vitest'
import {
  addPlayer,
  createMatch,
  endMatch,
  removePlayer,
  renamePlayer,
  setRoundCount,
  setScore,
  setWinRule,
} from './match'
import type { Match } from './model'
import {
  bestScores,
  describeFinal,
  describeStandings,
  distanceOf,
  sameSnapshot,
  takeSnapshot,
} from './standings'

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
  takeSnapshot(subject).standings.map(({ name, total, rank }) => [name, total, rank])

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

    expect(takeSnapshot(subject).standings.map((row) => row.name)).toEqual([
      'Player 2',
      'Player 1',
    ])
  })
})

describe('the snapshot', () => {
  it('holds the status and the standings, and nothing else', () => {
    const subject = match({ Raka: [1, null, 3], Dina: [null, 2] })

    expect(takeSnapshot(subject)).toEqual({
      version: 1,
      status: 'live',
      standings: [
        { id: 'Raka', name: 'Raka', total: 4, rank: 1 },
        { id: 'Dina', name: 'Dina', total: 2, rank: 2 },
      ],
    })
  })

  it('counts two snapshots as the same when they show the same', () => {
    const subject = match({ Raka: [10], Dina: [20] })
    const first = takeSnapshot(subject)

    expect(sameSnapshot(first, takeSnapshot(subject))).toBe(true)
    // Neither the number of rounds nor an empty score is anything that is shown.
    expect(sameSnapshot(first, takeSnapshot(setRoundCount(subject, 3)))).toBe(true)
    expect(sameSnapshot(first, takeSnapshot(setWinRule(subject, 'lowest')))).toBe(false)
    expect(sameSnapshot(first, takeSnapshot(removePlayer(subject, 'Raka')))).toBe(false)
    expect(sameSnapshot(first, takeSnapshot(endMatch(subject)))).toBe(false)
  })
})

describe('the sentence that announces a settle', () => {
  const sentence = (subject: Match) => describeStandings(takeSnapshot(subject))

  it('names the leader and everyone after', () => {
    const rows = { Raka: [10, 20], Dina: [20, 25], Bimo: [0, 0] }

    expect(sentence(match(rows))).toBe('Dina leads with 45. Raka 30. Bimo 0.')
  })

  it('names joint leaders together and writes a negative total with a minus', () => {
    expect(sentence(match({ Raka: [5], Dina: [5], Bimo: [-3] }))).toBe(
      'Raka and Dina lead with 5. Bimo −3.',
    )
    expect(sentence(match({ Raka: [5], Dina: [5], Bimo: [5] }))).toBe(
      'Raka, Dina, and Bimo lead with 5.',
    )
  })

  it('says nothing before the first score', () => {
    expect(sentence(createMatch(['a', 'b']))).toBe('')
  })
})

describe('the sentence that announces the end', () => {
  const sentence = (subject: Match) => describeFinal(takeSnapshot(subject))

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

describe('the distance to the leader', () => {
  const distances = (subject: Match) => {
    const { standings } = takeSnapshot(subject)
    return standings.map((row) => [row.name, distanceOf(row, standings)])
  }

  it('is the difference of the totals, and 0 for every leader', () => {
    expect(distances(match({ a: [30], b: [45], c: [45], d: [-5] }))).toEqual([
      ['b', 0],
      ['c', 0],
      ['a', 15],
      ['d', 50],
    ])
  })

  it('counts upwards where the lowest wins', () => {
    const lowest = setWinRule(match({ a: [30], b: [45] }), 'lowest')

    expect(distances(lowest)).toEqual([
      ['a', 0],
      ['b', 15],
    ])
  })

  it('is nothing before the first score', () => {
    expect(distances(match({ a: [], b: [] }))).toEqual([
      ['a', null],
      ['b', null],
    ])
  })
})

describe('the best score of a round', () => {
  const best = (subject: Match, round: number) => [...bestScores(subject, round)].sort()

  it('is that of every player who reached it, under the win rule', () => {
    const subject = match({ a: [30, 5], b: [45, 2], c: [45, 2] })

    expect(best(subject, 1)).toEqual(['b', 'c'])
    expect(best(subject, 2)).toEqual(['a'])
    expect(best(setWinRule(subject, 'lowest'), 1)).toEqual(['a'])
  })

  it('is nobody while a player has no score in the round', () => {
    expect(best(match({ a: [30], b: [null] }), 1)).toEqual([])
    expect(best(match({ a: [], b: [] }), 1)).toEqual([])
  })

  it('counts a score of 0, and negative ones', () => {
    expect(best(match({ a: [0], b: [-4] }), 1)).toEqual(['a'])
  })
})
