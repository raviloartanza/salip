// The settings of the effects (DESIGN.md, Effects), in seconds, and how the settle sequence is put
// together. The three durations and curves of DESIGN.md, Motion, are read from the stylesheet.

/** A change flashes in at the front edge of its lane. */
export const FLASH = 0.2
/** The totals run to their new value. */
export const COUNT = 0.5
/** Between two lanes of a crossing. */
export const STEP = 0.04
/** A new leader's lane opens and its letters widen. */
export const OPEN = 0.4
/** Between two lanes of Grid start, and between two slabs of the Shutter. */
export const ENTER_STEP = 0.05
export const SHUTTER_STEP = 0.06
/** All that is left of the motion under the reduced-motion preference. */
export const FADE = 0.15

/** When each lane of a crossing starts, for lanes given from the first rank down. */
export const crossingStarts = (count: number): number[] =>
  Array.from({ length: count }, (_, index) => (count - 1 - index) * STEP)

/** The crossing, and after it the leader takeover: the wipe, and the opening half a wipe later. */
export function settleSchedule(
  count: number,
  takeover: boolean,
  { surge, cut }: { surge: number; cut: number },
) {
  const crossed = (count - 1) * STEP + surge
  const wipe = crossed
  const open = wipe + cut / 2
  return { crossed, wipe, open, end: takeover ? Math.max(open + OPEN, wipe + cut) : crossed }
}

/** A duration as the stylesheet reports it, which a build may write as `.32s` or `320ms`. */
export function secondsOf(written: string): number {
  const text = written.trim()
  return text.endsWith('ms') ? parseFloat(text) / 1000 : parseFloat(text)
}

/** The four numbers of a `cubic-bezier()`. */
export const bezierOf = (written: string): number[] =>
  written.slice(written.indexOf('(') + 1, written.lastIndexOf(')')).split(',').map(Number)
