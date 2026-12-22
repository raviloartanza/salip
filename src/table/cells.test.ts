import { describe, expect, it } from 'vitest'
import { createMatch, setRoundCount, setScore } from '@/match/match'
import { tabStop } from './cells'

const match = setRoundCount(createMatch(['a', 'b']), 2)
const order = ['b', 'a']

describe('the score that Tab reaches', () => {
  it('is the one last active', () => {
    expect(tabStop(match, order, { playerId: 'a', round: 2 })).toEqual({ playerId: 'a', round: 2 })
  })

  it.each([null, { playerId: 'gone', round: 1 }, { playerId: 'a', round: 3 }])(
    'is the first empty one of the first round that has one, with %j last active',
    (last) => {
      let scored = setScore(match, 'a', 1, 1)
      expect(tabStop(scored, order, last)).toEqual({ playerId: 'b', round: 1 })
      scored = setScore(scored, 'b', 1, 2)
      expect(tabStop(scored, order, last)).toEqual({ playerId: 'b', round: 2 })
      scored = setScore(scored, 'b', 2, 2)
      expect(tabStop(scored, order, last)).toEqual({ playerId: 'a', round: 2 })
    },
  )

  it('is the first score of all when none is empty', () => {
    let full = match
    for (const id of order) for (const round of [1, 2]) full = setScore(full, id, round, 0)

    expect(tabStop(full, order, null)).toEqual({ playerId: 'b', round: 1 })
  })
})
