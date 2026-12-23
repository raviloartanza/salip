import { describe, expect, it } from 'vitest'
import { bezierOf, secondsOf } from './timing'

describe('the motion tokens, as the browser reports them', () => {
  it.each([
    ['300ms', 0.3],
    ['.6s', 0.6],
    [' 140ms ', 0.14],
  ])('reads %j as seconds', (written, seconds) => {
    expect(secondsOf(written)).toBe(seconds)
  })

  it.each(['cubic-bezier(0.8, 0, 0.1, 1)', ' cubic-bezier(.8,0,.1,1)'])(
    'reads the curve of %j',
    (written) => {
      expect(bezierOf(written)).toEqual([0.8, 0, 0.1, 1])
    },
  )
})
