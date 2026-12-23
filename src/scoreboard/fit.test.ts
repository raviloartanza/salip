// The sizes of DESIGN.md, Typography: what jsdom cannot measure is measured by the caller.
import { describe, expect, it } from 'vitest'
import { fittedStretch, lineSize, rankSize } from './fit'

/** A line as it is measured: per pixel of its own size, the rank's, the others' per pixel of the name. */
const line = (name: number, { rank = 0.6, total = 0.4 } = {}) => ({ rank, name, total })

describe('the one size of the line', () => {
  it('lets the letters fill 78% of the block where the longest line fits', () => {
    // The letters reach 0.93 of the size, from the ascenders to the descenders.
    expect(lineSize({ width: 100, height: 900, room: 820, lines: [line(2)] })).toBe(83)
  })

  it('is as large as the longest line, its name narrowed to 62, has room for', () => {
    // 820 / (0.36 * 0.6 + 2 * 0.24 + 3 + 0.4)
    expect(lineSize({ width: 720, height: 900, room: 820, lines: [line(1.5), line(3)] })).toBe(200)
  })

  it('is never less than 45% of the block in capitals, and the name then too long is cut', () => {
    expect(lineSize({ width: 180, height: 900, room: 820, lines: [line(12)] })).toBe(110)
  })

  it('has as its floor no more than an eighth of the height, so that a wide block cuts no short name', () => {
    expect(lineSize({ width: 720, height: 900, room: 820, lines: [line(20)] })).toBe(112)
  })

  it('keeps room for a rank that is never under 16 px', () => {
    // At 23 px the rank would be 8 px: it takes 16, and the rest shares what is left.
    expect(lineSize({ width: 1000, height: 60, room: 100, lines: [line(3)] })).toBe(23)
  })

  it('has one gap less on a line without a rank', () => {
    // 820 / (0.24 + 3 + 0.4)
    expect(lineSize({ width: 720, height: 900, room: 820, lines: [line(3, { rank: 0 })] })).toBe(225)
  })

  it('is a whole number of pixels, and 0 where there is no room at all', () => {
    expect(lineSize({ width: 0, height: -4, room: -4, lines: [line(2)] })).toBe(0)
  })
})

describe('the size of the ranks', () => {
  it('is 0.36 of the name, and never under 16 px', () => {
    expect(rankSize(150)).toBe(54)
    expect(rankSize(40)).toBe(16)
  })
})

describe('the width of the typeface that a text takes', () => {
  it('is the preferred one where the text fits', () => {
    expect(fittedStretch({ room: 500, narrowest: 300, preferred: 480, width: 100 })).toBe(100)
  })

  it('narrows as far as the room asks', () => {
    expect(fittedStretch({ room: 400, narrowest: 300, preferred: 500, width: 100 })).toBe(81)
  })

  it('goes no narrower than 62', () => {
    expect(fittedStretch({ room: 200, narrowest: 300, preferred: 500, width: 100 })).toBe(62)
  })
})
