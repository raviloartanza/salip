import { describe, expect, it } from 'vitest'
import {
  addPlayer,
  countScoresAfter,
  createMatch,
  matchTitle,
  parseScore,
  removePlayer,
  renameMatch,
  renamePlayer,
  setRoundCount,
  setScore,
  setWinRule,
  shownName,
} from './match'

const match = () => createMatch(['a', 'b'])

describe('a new match', () => {
  it('has two unnamed players, 20 empty rounds, and highest wins', () => {
    expect(match()).toEqual({
      version: 1,
      name: '',
      winRule: 'highest',
      status: 'live',
      roundCount: 20,
      players: [
        { id: 'a', name: '', scores: Array(20).fill(null) },
        { id: 'b', name: '', scores: Array(20).fill(null) },
      ],
    })
  })

  it('shows names for what has none', () => {
    expect(matchTitle('')).toBe('Untitled match')
    expect(matchTitle('   ')).toBe('Untitled match')
    expect(matchTitle(' Friday final ')).toBe('Friday final')
    expect(shownName({ name: '' }, 1)).toBe('Player 2')
    expect(shownName({ name: ' Raka ' }, 0)).toBe('Raka')
  })
})

describe('names', () => {
  it('renames the match and a player without touching the match it was given', () => {
    const before = match()

    const after = renamePlayer(renameMatch(before, 'Friday final'), 'b', 'Raka')

    expect(after.name).toBe('Friday final')
    expect(after.players[1].name).toBe('Raka')
    expect(before).toEqual(match())
  })

  it('cuts the match name at 60 characters and a player name at 24', () => {
    expect(renameMatch(match(), 'x'.repeat(80)).name).toHaveLength(60)
    expect(renamePlayer(match(), 'a', 'x'.repeat(40)).players[0].name).toHaveLength(24)
  })

  it('never cuts a character in half', () => {
    expect(renamePlayer(match(), 'a', 'x'.repeat(23) + '🂡').players[0].name).toBe('x'.repeat(23))
  })

  it('removes control characters and characters that reverse the direction of text', () => {
    const name = 'Ra\u0000k\u202Ea\n\u2066!\u200F\u061C\u007F\u009F'

    expect(renameMatch(match(), name).name).toBe('Raka!')
    expect(renamePlayer(match(), 'a', name).players[0].name).toBe('Raka!')
  })
})

describe('players', () => {
  it('adds a player with empty scores for every round', () => {
    const after = addPlayer(setRoundCount(match(), 3), 'c')

    expect(after.players.map((player) => player.id)).toEqual(['a', 'b', 'c'])
    expect(after.players[2]).toEqual({ id: 'c', name: '', scores: [null, null, null] })
  })

  it('holds at most 16 players', () => {
    let full = match()
    for (let i = 2; i < 16; i++) full = addPlayer(full, `p${i}`)

    expect(full.players).toHaveLength(16)
    expect(addPlayer(full, 'seventeenth')).toBe(full)
  })

  it('removes a player, but never the last one', () => {
    const one = removePlayer(match(), 'a')

    expect(one.players.map((player) => player.id)).toEqual(['b'])
    expect(removePlayer(one, 'b')).toBe(one)
  })
})

describe('rounds', () => {
  const scored = setScore(setScore(match(), 'a', 20, 5), 'b', 19, -3)

  it('adds and removes rounds at the end', () => {
    const longer = setRoundCount(scored, 21)
    const shorter = setRoundCount(scored, 19)

    expect(longer.roundCount).toBe(21)
    expect(longer.players[0].scores).toHaveLength(21)
    expect(longer.players[0].scores.slice(19)).toEqual([5, null])
    expect(shorter.players[0].scores).toEqual(Array(19).fill(null))
    expect(shorter.players[1].scores[18]).toBe(-3)
  })

  it('keeps 1 to 100 rounds', () => {
    expect(setRoundCount(match(), 0).roundCount).toBe(1)
    expect(setRoundCount(match(), 101).roundCount).toBe(100)
    expect(setRoundCount(match(), 100).players[0].scores).toHaveLength(100)
    const unchanged = match()
    expect(setRoundCount(unchanged, 20)).toBe(unchanged)
    expect(setRoundCount(unchanged, 2.5)).toBe(unchanged)
  })

  it('counts the scores a shorter match would lose', () => {
    expect(countScoresAfter(scored, 20)).toBe(0)
    expect(countScoresAfter(scored, 19)).toBe(1)
    expect(countScoresAfter(scored, 18)).toBe(2)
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
    expect(renameMatch(before, '')).toBe(before)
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
