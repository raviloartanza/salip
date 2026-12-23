// The sizes of DESIGN.md, Typography: what jsdom cannot measure is measured by the caller.
import { describe, expect, it } from 'vitest'
import { fittedStretch, nameSize, rankSize, totalSize, wideShare } from './fit'

/** A text's length at 100 px and width 62. */
const letters = (count: number) => count * 45

describe('the one size of the names', () => {
  it('fills the width of the column while the longest name fits the height', () => {
    expect(nameSize({ column: 164, width: 146, room: 504, longest: letters(4) })).toBe(146)
  })

  it('is as large as the longest name, narrowed to 62, has room for', () => {
    expect(nameSize({ column: 164, width: 146, room: 504, longest: letters(10) })).toBe(112)
  })

  it('is never less than 45% of the column, and the name that is then too long is cut', () => {
    expect(nameSize({ column: 164, width: 146, room: 504, longest: letters(24) })).toBe(73)
  })

  it('has as its floor no more than a sixth of the height, so that a wide column cuts no short name', () => {
    // Two players on a laptop: 45% of the column would set "Player 1" longer than the screen.
    expect(nameSize({ column: 719, width: 703, room: 510, longest: letters(8) })).toBe(141)
    expect(nameSize({ column: 719, width: 703, room: 510, longest: letters(24) })).toBe(85)
  })

  it('is a whole number of pixels, and 0 where there is no room at all', () => {
    expect(nameSize({ column: 45, width: 35.5, room: 500, longest: letters(2) })).toBe(35)
    expect(nameSize({ column: 45, width: 0, room: -4, longest: letters(2) })).toBe(0)
  })
})

describe('the one size of the totals', () => {
  it('is set by the longest, narrowed to 62, in the width of the column', () => {
    expect(totalSize({ width: 146, longest: letters(3), tallest: 144 })).toBe(108)
  })

  it('is no taller than its share of the column', () => {
    expect(totalSize({ width: 703, longest: letters(2), tallest: 144 })).toBe(144)
  })
})

describe('the width of the typeface that a text takes', () => {
  it('is the preferred one where the text fits', () => {
    expect(fittedStretch({ room: 500, narrowest: 300, preferred: 480, width: 100 })).toBe(100)
    expect(fittedStretch({ room: 500, narrowest: 300, preferred: 480, width: 125 })).toBe(125)
  })

  it('narrows as far as the room asks', () => {
    expect(fittedStretch({ room: 400, narrowest: 300, preferred: 500, width: 100 })).toBe(81)
  })

  it('goes no narrower than 62', () => {
    expect(fittedStretch({ room: 200, narrowest: 300, preferred: 500, width: 100 })).toBe(62)
  })
})

describe("the leader's share of the width", () => {
  it('is 1.75 times that of another column', () => {
    expect(wideShare(1, 3)).toBe(1.75)
    expect(wideShare(1, 7)).toBe(1.75)
  })

  it('is never more than 56% of the screen', () => {
    const share = wideShare(1, 1)

    expect(share / (share + 1)).toBeCloseTo(0.56)
  })

  it('is 1.75 for joint leaders, who together have more', () => {
    expect(wideShare(2, 1)).toBe(1.75)
  })
})

describe('the size of the ranks', () => {
  it('is half that of the totals', () => {
    expect(rankSize(144)).toBe(72)
    expect(rankSize(39)).toBe(20)
  })

  it('stays readable beside a total so long that its digits are small', () => {
    expect(rankSize(9)).toBe(14)
  })
})
