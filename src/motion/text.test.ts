import { describe, expect, it } from 'vitest'
import { graphemes, rollCells } from './text'

describe('the letters of a name', () => {
  it('keeps a letter with its accent, and an emoji whole', () => {
    expect(graphemes('Jose\u0301 👩‍🚀')).toEqual(['J', 'o', 's', 'e\u0301', ' ', '👩‍🚀'])
  })
})

describe('the cells of a rolling figure', () => {
  it('rolls each digit that changes on its own, the last one first', () => {
    expect(rollCells('145', '198')).toEqual([
      { from: '1', to: '1', order: null },
      { from: '4', to: '9', order: 1 },
      { from: '5', to: '8', order: 0 },
    ])
  })

  it('holds the figures where they start when one gets longer or shorter', () => {
    expect(rollCells('9', '10')).toEqual([
      { from: '9', to: '1', order: 1 },
      { from: '', to: '0', order: 0 },
    ])
    expect(rollCells('−12', '5')).toEqual([
      { from: '−', to: '5', order: 2 },
      { from: '1', to: '', order: 1 },
      { from: '2', to: '', order: 0 },
    ])
  })

  // A total ends at the top of its block, so its last figure is the one that stays put.
  it('holds the figures where they end, when they are set from there', () => {
    expect(rollCells('9', '10', 'end')).toEqual([
      { from: '', to: '1', order: 1 },
      { from: '9', to: '0', order: 0 },
    ])
    expect(rollCells('−12', '5', 'end')).toEqual([
      { from: '−', to: '', order: 2 },
      { from: '1', to: '', order: 1 },
      { from: '2', to: '5', order: 0 },
    ])
  })
})
