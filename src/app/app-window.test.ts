import { describe, expect, it } from 'vitest'
import { windowOf } from './app-window'

describe('the window that was in view', () => {
  it.each([
    [null, 'scoreboard'],
    ['scoreboard', 'scoreboard'],
    ['table', 'table'],
    ['anything', 'scoreboard'],
  ])('reads %j as the %s', (stored, name) => {
    expect(windowOf(stored)).toBe(name)
  })
})
