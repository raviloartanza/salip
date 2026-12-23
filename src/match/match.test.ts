import { describe, expect, it } from 'vitest'
import {
  addPlayer,
  countScoresAfter,
  createMatch,
  endMatch,
  hasScore,
  hasScoreAfter,
  isRoundComplete,
  lastScoredRound,
  roundToFill,
  newMatch,
  parseScore,
  reopenMatch,
  removePlayer,
  renamePlayer,
  setRoundCount,
  setScore,
  setWinRule,
  shownName,
} from './match'
import type { Match } from './model'

const match = () => createMatch(['a', 'b'])

describe('a new match', () => {
  it('has two unnamed players, 10 empty rounds, and highest wins', () => {
    expect(match()).toEqual({
      version: 1,
      winRule: 'highest',
      status: 'live',
      roundCount: 10,
      players: [
        { id: 'a', name: '', scores: Array(10).fill(null) },
        { id: 'b', name: '', scores: Array(10).fill(null) },
      ],
    })
  })

  it('shows names for what has none', () => {
    expect(shownName({ name: '' }, 1)).toBe('Player 2')
    expect(shownName({ name: ' Raka ' }, 0)).toBe('Raka')
  })
})

describe('names', () => {
  it('renames a player without touching the match it was given', () => {
    const before = match()

    const after = renamePlayer(before, 'b', 'Raka')

    expect(after.players[1].name).toBe('Raka')
    expect(before).toEqual(match())
  })

  it('cuts a player name at 24 characters', () => {
    expect(renamePlayer(match(), 'a', 'x'.repeat(40)).players[0].name).toHaveLength(24)
  })

  it('never cuts a character in half', () => {
    expect(renamePlayer(match(), 'a', 'x'.repeat(23) + '🂡').players[0].name).toBe('x'.repeat(23))
  })

  it('removes control characters and characters that reverse the direction of text', () => {
    const name = 'Ra\u0000k\u202Ea\n\u2066!\u200F\u061C\u007F\u009F'

    expect(renamePlayer(match(), 'a', name).players[0].name).toBe('Raka!')
  })
})

describe('players', () => {
  it('adds a player with empty scores for every round', () => {
    const after = addPlayer(setRoundCount(match(), 3), 'c')

    expect(after.players.map((player) => player.id)).toEqual(['a', 'b', 'c'])
    expect(after.players[2]).toEqual({ id: 'c', name: '', scores: [null, null, null] })
  })

  it('holds at most 8 players', () => {
    let full = match()
    for (let i = 2; i < 8; i++) full = addPlayer(full, `p${i}`)

    expect(full.players).toHaveLength(8)
    expect(addPlayer(full, 'ninth')).toBe(full)
  })

  it('removes a player, but never the last one', () => {
    const one = removePlayer(match(), 'a')

    expect(one.players.map((player) => player.id)).toEqual(['b'])
    expect(removePlayer(one, 'b')).toBe(one)
  })
})

describe('rounds', () => {
  const scored = setScore(setScore(match(), 'a', 10, 5), 'b', 9, -3)

  it('adds and removes rounds at the end', () => {
    const longer = setRoundCount(scored, 11)
    const shorter = setRoundCount(scored, 9)

    expect(longer.roundCount).toBe(11)
    expect(longer.players[0].scores).toHaveLength(11)
    expect(longer.players[0].scores.slice(9)).toEqual([5, null])
    expect(shorter.players[0].scores).toEqual(Array(9).fill(null))
    expect(shorter.players[1].scores[8]).toBe(-3)
  })

  it('keeps 1 to 100 rounds', () => {
    expect(setRoundCount(match(), 0).roundCount).toBe(1)
    expect(setRoundCount(match(), 101).roundCount).toBe(100)
    expect(setRoundCount(match(), 100).players[0].scores).toHaveLength(100)
    const unchanged = match()
    expect(setRoundCount(unchanged, 10)).toBe(unchanged)
    expect(setRoundCount(unchanged, 2.5)).toBe(unchanged)
  })

  it('counts the scores a shorter match would lose', () => {
    expect(countScoresAfter(scored, 10)).toBe(0)
    expect(countScoresAfter(scored, 9)).toBe(1)
    expect(countScoresAfter(scored, 8)).toBe(2)
  })
})

describe('scores', () => {
  it('enters, changes, and clears a score', () => {
    const entered = setScore(match(), 'a', 1, 25)
    const changed = setScore(entered, 'a', 1, -10)
    const cleared = setScore(changed, 'a', 1, null)

    expect(entered.players[0].scores[0]).toBe(25)
    expect(changed.players[0].scores[0]).toBe(-10)
    expect(cleared.players[0].scores[0]).toBeNull()
    expect(entered.players[1]).toBe(changed.players[1])
  })

  it.each([100_000, -100_000, 1.5, Number.NaN])('refuses %s', (score) => {
    const before = match()

    expect(setScore(before, 'a', 1, score)).toBe(before)
  })

  it('refuses a round or a player the match does not have', () => {
    const before = match()

    expect(setScore(before, 'a', 0, 1)).toBe(before)
    expect(setScore(before, 'a', 21, 1)).toBe(before)
    expect(setScore(before, 'nobody', 1, 1)).toBe(before)
  })

  it('gives back the same match when nothing changes', () => {
    const before = setScore(match(), 'a', 1, 5)

    expect(setScore(before, 'a', 1, 5)).toBe(before)
    expect(setWinRule(before, 'highest')).toBe(before)
    expect(renamePlayer(before, 'a', '')).toBe(before)
  })
})

describe('what was typed for a score', () => {
  it.each([
    ['', null],
    ['-', null],
    ['−', null],
    ['0', 0],
    ['-0', 0],
    ['25', 25],
    ['007', 7],
    [' 12 ', 12],
    ['-99999', -99_999],
    ['−5', -5],
    ['99999', 99_999],
  ])('reads %j as %s', (text, score) => {
    const result = parseScore(text)

    expect(result).toEqual({ ok: true, score })
    expect(Object.is(result.ok && result.score, -0)).toBe(false)
  })

  it.each(['100000', '-100000', '1.5', '1,234', 'abc', '5-', '--5', '+5', '1e3', '0x10'])(
    'refuses %j',
    (text) => {
      expect(parseScore(text)).toEqual({ ok: false })
    },
  )
})

/** A match of three players, five rounds, a score, and the lowest total winning. */
const played = () => {
  let now = addPlayer(match(), 'c')
  now = renamePlayer(renamePlayer(now, 'a', 'Raka'), 'b', 'Dina')
  now = setRoundCount(setWinRule(now, 'lowest'), 5)
  return setScore(now, 'b', 1, 0)
}

describe('ending a match', () => {
  it('needs a score, and a score of 0 is one', () => {
    expect(hasScore(match())).toBe(false)
    expect(endMatch(match())).toEqual(match())
    expect(hasScore(played())).toBe(true)
    expect(endMatch(played())).toEqual({ ...played(), status: 'ended' })
  })

  it.each([
    ['a score', (m: Match) => setScore(m, 'a', 2, 7)],
    ['a cleared score', (m: Match) => setScore(m, 'b', 1, null)],
    ['a new player', (m: Match) => addPlayer(m, 'd')],
    ['the name of a player', (m: Match) => renamePlayer(m, 'a', 'Bimo')],
    ['the removal of a player', (m: Match) => removePlayer(m, 'a')],
    ['the number of rounds', (m: Match) => setRoundCount(m, 9)],
    ['the win rule', (m: Match) => setWinRule(m, 'highest')],
  ])('locks %s', (_, change) => {
    const ended = endMatch(played())

    expect(change(ended)).toBe(ended)
  })

  it('is taken back by reopening, which unlocks', () => {
    const reopened = reopenMatch(endMatch(played()))

    expect(reopened).toEqual(played())
    expect(setScore(reopened, 'a', 1, 3).players[0].scores[0]).toBe(3)
  })

  it('leaves a live match as it is when it is reopened', () => {
    const live = played()

    expect(reopenMatch(live)).toBe(live)
  })
})

describe('the match that follows', () => {
  const ids = () => {
    let next = 0
    return () => `n${++next}`
  }

  it('can be empty: two new players, 10 rounds, the same win rule', () => {
    expect(newMatch(endMatch(played()), ids(), null)).toEqual({
      ...createMatch(['n1', 'n2']),
      winRule: 'lowest',
    })
  })

  it('can keep the players, in the order in which they stand, without their scores', () => {
    const next = newMatch(endMatch(played()), ids(), ['c', 'a', 'b'])

    expect(next).toEqual({
      version: 1,
      winRule: 'lowest',
      status: 'live',
      roundCount: 10,
      players: [
        { id: 'n1', name: '', scores: Array(10).fill(null) },
        { id: 'n2', name: 'Raka', scores: Array(10).fill(null) },
        { id: 'n3', name: 'Dina', scores: Array(10).fill(null) },
      ],
    })
  })
})

describe('where a match stands in its rounds', () => {
  const scored = (...rows: (number | null)[][]) =>
    rows.reduce(
      (built, scores, player) =>
        scores.reduce<Match>(
          (now, score, round) => setScore(now, ['a', 'b'][player], round + 1, score),
          built,
        ),
      setRoundCount(match(), 3),
    )

  it('says a round is complete once every player has a score in it', () => {
    const subject = scored([1, 2], [3, null])

    expect([1, 2, 3].map((round) => isRoundComplete(subject, round))).toEqual([true, false, false])
  })

  it('says whether a later round holds a score', () => {
    const subject = scored([1, null], [null, 0])

    expect([1, 2, 3].map((round) => hasScoreAfter(subject, round))).toEqual([true, false, false])
  })

  it('knows the last round that holds a score, the first where none does', () => {
    expect(lastScoredRound(scored())).toBe(1)
    expect(lastScoredRound(scored([1, null, 3], [2]))).toBe(3)
  })

  it('has its first round to fill before the first score', () => {
    expect(roundToFill(scored())).toBe(1)
  })

  it('has the newest round with a score to fill while a player is missing in it', () => {
    expect(roundToFill(scored([1, 2], [3]))).toBe(2)
    // One left open further back, as for a player who came later, is not asked for again.
    expect(roundToFill(scored([1, 2], [null, 4]))).toBe(3)
  })

  it('goes on to the next round once the newest is complete', () => {
    expect(roundToFill(scored([1], [3]))).toBe(2)
  })

  it('has no round to fill after the last one, or once the match has ended', () => {
    expect(roundToFill(scored([1, 2, 3], [4, 5, 6]))).toBeNull()
    expect(roundToFill(endMatch(scored([1], [2])))).toBeNull()
  })
})

describe('a player who is added with a name', () => {
  it('has it from the start, cleaned and cut as a rename would', () => {
    const added = addPlayer(match(), 'c', `Bi\u202Emo${'o'.repeat(30)}`)

    expect(added.players[2].name).toBe(`Bimo${'o'.repeat(20)}`)
  })
})
