import { describe, expect, it } from 'vitest'
import { panelOf } from './panel'

describe('the panel in the address', () => {
  it.each([
    ['', 'table'],
    ['#', 'table'],
    ['#scoreboard', 'scoreboard'],
    ['#menu', 'table'],
  ])('reads %j as the %s', (hash, panel) => {
    expect(panelOf(hash)).toBe(panel)
  })
})
