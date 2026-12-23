// The geometry and the times of a change of window (DESIGN.md, Effects), without the screen: the
// line of a player, once standing and once lying, and when each one sets off.
import { BEATS } from './timing'

export type Point = { x: number; y: number }
export type Box = { x: number; y: number; w: number; h: number }

/**
 * A player's line: where it starts, which way it runs, in degrees, how long it is, and how thick.
 * A block and a row are both one, a quarter turn apart.
 */
export type Line = Point & { angle: number; length: number; thickness: number }

/** A block stands on its foot and is read upwards; a row starts at its left and is read across. */
export const lineOf = ({ x, y, w, h }: Box, standing: boolean): Line =>
  standing
    ? { x: x + w / 2, y: y + h, angle: -90, length: h, thickness: w }
    : { x, y: y + h / 2, angle: 0, length: w, thickness: h }

const turn = ({ angle }: Line) => {
  const radians = (angle * Math.PI) / 180
  return { cos: Math.cos(radians), sin: Math.sin(radians) }
}

/** Where `point` lies on `line`: how far along from its start, and how far beside its middle. */
export function onLine(line: Line, point: Point): { along: number; beside: number } {
  const { cos, sin } = turn(line)
  const [dx, dy] = [point.x - line.x, point.y - line.y]
  return {
    along: round(dx * cos + dy * sin),
    beside: round(dy * cos - dx * sin),
  }
}

export function pointOn(line: Line, { along, beside }: { along: number; beside: number }): Point {
  const { cos, sin } = turn(line)
  return {
    x: line.x + along * cos - beside * sin,
    y: line.y + along * sin + beside * cos,
  }
}

/** Under a thousandth of a pixel is nothing, and the cosine of a quarter turn is not quite zero. */
const round = (value: number) => Math.round(value * 1000) / 1000

/** A `cubic-bezier()` as a function of time, both from 0 to 1. */
export function curveOf([x1, y1, x2, y2]: number[]): (time: number) => number {
  const at = (a: number, b: number, t: number) =>
    3 * a * t * (1 - t) ** 2 + 3 * b * t ** 2 * (1 - t) + t ** 3
  return (time) => {
    if (time <= 0) return 0
    if (time >= 1) return 1
    // By halves: the curve rises all the way.
    let low = 0
    let high = 1
    for (let i = 0; i < 30; i++) {
      const middle = (low + high) / 2
      if (at(x1, x2, middle) < time) low = middle
      else high = middle
    }
    return at(y1, y2, (low + high) / 2)
  }
}

export type ChangePlan = {
  /** When each line sets off, the leader first, in ms. */
  delays: number[]
  duration: number
  /** How much of its way the change has come at a time, over all lines: 0 to 1. */
  progressAt: (time: number) => number
  /** The time at which it has come that far. */
  timeAt: (progress: number) => number
}

/** `travel` is in ms, and `ease` is its curve. */
export function planChange(
  count: number,
  { travel, ease }: { travel: number; ease: (time: number) => number },
): ChangePlan {
  const delays = Array.from({ length: count }, (_, i) => Math.round(i * BEATS.window * 1000))
  const duration = travel + (delays.at(-1) ?? 0)
  const progressAt = (time: number) =>
    delays.reduce((sum, delay) => sum + ease((time - delay) / travel), 0) / delays.length
  const timeAt = (progress: number) => {
    if (progress <= 0) return 0
    if (progress >= 1) return duration
    let low = 0
    let high = duration
    for (let i = 0; i < 24; i++) {
      const middle = (low + high) / 2
      if (progressAt(middle) < progress) low = middle
      else high = middle
    }
    return (low + high) / 2
  }
  return { delays, duration, progressAt, timeAt }
}
