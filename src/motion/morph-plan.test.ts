import { describe, expect, it } from 'vitest'
import { curveOf, lineOf, onLine, planChange, pointOn } from './morph-plan'

const travel = curveOf([0.5, 0, 0, 1])

describe('the travel curve', () => {
  it('starts and ends where it should, and is fast early and hard at its stop', () => {
    expect(travel(0)).toBe(0)
    expect(travel(1)).toBe(1)
    expect(travel(0.3125)).toBeCloseTo(0.5, 3)
    expect(travel(0.56)).toBeCloseTo(0.896, 2)
  })
})

describe('the line of a player', () => {
  // A block stands: its line is read upwards from the middle of its lower edge.
  it('of a standing block starts at the middle of its foot and runs up, as thick as it is wide', () => {
    expect(lineOf({ x: 480, y: 0, w: 480, h: 900 }, true)).toEqual({
      x: 720,
      y: 900,
      angle: -90,
      length: 900,
      thickness: 480,
    })
  })

  it('of a row starts at the middle of its left edge and runs across', () => {
    expect(lineOf({ x: 24, y: 132, w: 1392, h: 117 }, false)).toEqual({
      x: 24,
      y: 190.5,
      angle: 0,
      length: 1392,
      thickness: 117,
    })
  })

  it.each([
    ['standing', lineOf({ x: 480, y: 0, w: 480, h: 900 }, true)],
    ['lying', lineOf({ x: 24, y: 132, w: 1392, h: 117 }, false)],
  ])('holds a point of a %s line by how far along it and how far beside it lies', (_, line) => {
    const point = { x: 710, y: 80 }

    const held = onLine(line, point)

    const back = pointOn(line, held)
    expect(back.x).toBeCloseTo(point.x, 6)
    expect(back.y).toBeCloseTo(point.y, 6)
  })

  it('counts along from the foot of a standing block', () => {
    const line = lineOf({ x: 0, y: 0, w: 480, h: 900 }, true)

    expect(onLine(line, { x: 250, y: 100 })).toEqual({
      along: 800,
      beside: 10,
    })
  })
})

describe('a change of window', () => {
  const plan = (count: number) => planChange(count, { travel: 600, ease: travel })

  it('starts the lines 30 ms apart from the leader on, each for a travel', () => {
    expect(plan(8).delays).toEqual([0, 30, 60, 90, 120, 150, 180, 210])
    expect(plan(8).duration).toBe(810)
    expect(plan(1).duration).toBe(600)
  })

  // A drag sets the time, and what is seen should follow the finger, not the curve.
  it.each([0, 0.1, 0.25, 0.5, 0.75, 0.9, 1])(
    'has come %s of its way at the time given for that',
    (part) => {
      const change = plan(5)

      expect(change.progressAt(change.timeAt(part))).toBeCloseTo(part, 3)
    },
  )

  it('begins at once and ends at its end', () => {
    expect(plan(5).timeAt(0)).toBe(0)
    expect(plan(5).timeAt(1)).toBe(720)
    expect(plan(5).timeAt(-2)).toBe(0)
    expect(plan(5).timeAt(2)).toBe(720)
  })
})
