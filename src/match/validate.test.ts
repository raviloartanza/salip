import { describe, expect, it } from 'vitest'
import { addPlayer, createMatch, renamePlayer, setScore } from './match'
import type { Snapshot } from './model'
import { takeSnapshot } from './standings'
import { parseMatch, parseSnapshot } from './validate'

function fullMatch() {
  let match = createMatch(['a', 'b'])
  for (let i = 2; i < 8; i++) match = addPlayer(match, `p${i}`)
  match = renamePlayer(match, 'a', 'Raka')
  return setScore(match, 'a', 1, -99_999)
}

const wire = (value: unknown) => JSON.parse(JSON.stringify(value))

describe('a stored match', () => {
  it('comes back as it was saved', () => {
    expect(parseMatch(wire(fullMatch()))).toEqual(fullMatch())
  })

  const good = () => wire(createMatch(['a', 'b']))

  it.each([
    ['nothing', () => null],
    ['a list', () => []],
    ['another version', () => ({ ...good(), version: 2 })],
    ['a field too many', () => ({ ...good(), extra: 1 })],
    ['a field missing', () => ({ ...good(), winRule: undefined })],
    ['an unknown win rule', () => ({ ...good(), winRule: 'first' })],
    ['an unknown status', () => ({ ...good(), status: 'paused' })],
    // The form of before the match name went is set aside like any other that cannot be read.
    ['a match name', () => ({ ...good(), name: 'Friday final' })],
    ['no rounds', () => ({ ...good(), roundCount: 0 })],
    ['101 rounds', () => ({ ...good(), roundCount: 101 })],
    ['no players', () => ({ ...good(), players: [] })],
    ['9 players', () => ({ ...good(), players: wire(fullMatch()).players.concat({ ...good().players[0], id: 'ninth' }) })],
    ['the same player twice', () => ({ ...good(), players: [good().players[0], good().players[0]] })],
    ['a player with no id', () => ({ ...good(), players: [{ name: '', scores: [] }] })],
    ['fewer scores than rounds', () => ({ ...good(), roundCount: 21 })],
    [
      'a score out of range',
      () => ({
        ...good(),
        roundCount: 1,
        players: [{ id: 'a', name: '', scores: [100_000] }],
      }),
    ],
    [
      'a score that is text',
      () => ({ ...good(), roundCount: 1, players: [{ id: 'a', name: '', scores: ['5'] }] }),
    ],
  ])('is refused when it is %s', (_, value) => {
    expect(parseMatch(value())).toBeNull()
  })
})

describe('a snapshot', () => {
  const good = (): Snapshot => wire(takeSnapshot(fullMatch()))

  it('passes as taken, also the largest one', () => {
    expect(parseSnapshot(good())).toEqual(good())
    expect(parseSnapshot(wire(takeSnapshot(createMatch(['a', 'b']))))).not.toBeNull()
  })

  it('loses the control characters and direction marks in its names', () => {
    const dirty = good()
    dirty.standings[0].name = 'Ra\u2067ka\n'

    const clean = parseSnapshot(dirty)

    expect(clean?.standings[0].name).toBe('Raka')
  })

  const row = (patch: object) => () => {
    const snapshot = good()
    Object.assign(snapshot.standings[0], patch)
    return snapshot
  }

  it.each([
    ['nothing', () => undefined],
    ['text', () => 'snapshot'],
    ['another version', () => ({ ...good(), version: 2 })],
    ['a field too many', () => ({ ...good(), viewers: 3 })],
    ['a field missing', () => ({ ...good(), status: undefined })],
    ['an unknown status', () => ({ ...good(), status: 'paused' })],
    ['a match name', () => ({ ...good(), name: 'Friday final' })],
    ['a win rule', () => ({ ...good(), winRule: 'highest' })],
    ['a round', () => ({ ...good(), round: { last: 1, count: 20 } })],
    ['no standings', () => ({ ...good(), standings: [] })],
    ['9 standings', () => ({ ...good(), standings: [...good().standings, { ...good().standings[0], id: 'ninth' }] })],
    ['the same player twice', () => ({ ...good(), standings: Array(2).fill(good().standings[0]) })],
    ['a row field too many', row({ scores: [1] })],
    ['an id that is empty', row({ id: '' })],
    ['an id that is very long', row({ id: 'x'.repeat(65) })],
    ['a player name too long', row({ name: 'x'.repeat(25) })],
    ['a name that is not text', row({ name: 7 })],
    ['a total with a fraction', row({ total: 1.5 })],
    ['a total beyond 100 scores', row({ total: 100 * 99_999 + 1 })],
    ['a change of a total', row({ change: 0 })],
    ['rank 0', row({ rank: 0 })],
    ['rank 9', row({ rank: 9 })],
    ['a rank that is text', row({ rank: '1' })],
  ])('is refused when it is %s', (_, value) => {
    expect(parseSnapshot(value())).toBeNull()
  })
})
