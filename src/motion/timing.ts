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

// The finale (DESIGN.md, Effects: Finale).

/** A beat in which the header turns to FINAL. */
const LEAD = 0.4
/** Between the first two strikes. Each gap after it is shorter, down to the shortest. */
const FIRST_GAP = 0.45
const QUICKEN = 0.8
const SHORTEST_GAP = 0.1
/** A blade crosses its lane, and the lane lets go while it is still under way. */
export const BLADE = 0.18
const LET_GO = 0.1
/** A struck lane falls off the screen. The later ones are quicker, as the strikes are. */
const FIRST_FALL = 0.45
const SHORTEST_FALL = 0.28
/** Nothing moves while the last two hold. */
export const HOLD = 0.7
/** The champion starts to grow while the runner-up is still falling. */
const UNDER = 0.25
/** The champion's total runs up from zero. */
export const COUNT_UP = 1
/** The standings come in just before the champion has arrived, one row shortly after another. */
const EARLY = 0.12
export const ROWS_IN = 0.24

export type Strike = {
  /** When the blade starts, when the lane lets go, and how long it then falls. */
  at: number
  falls: number
  fall: number
}

const strikeAt = (at: number, fall: number): Strike => ({ at, falls: at + LET_GO, fall })

/**
 * When everything of the finale happens. `early` groups of lanes leave before the hold, and `last`
 * says whether one more leaves after it.
 */
export function finaleSchedule(
  early: number,
  last: boolean,
  { surge, cut }: { surge: number; cut: number },
) {
  const strikes: Strike[] = []
  let at = LEAD
  for (let index = 0; index < early; index++) {
    if (index > 0) at += Math.max(SHORTEST_GAP, FIRST_GAP * QUICKEN ** (index - 1))
    strikes.push(strikeAt(at, Math.max(SHORTEST_FALL, FIRST_FALL * 0.92 ** index)))
  }
  const gone = strikes.at(-1)
  const held = (gone ? gone.falls + gone.fall : LEAD) + HOLD
  const runnerUp = last ? strikeAt(held, FIRST_FALL) : null
  const grow = runnerUp ? held + UNDER : held
  const total = grow + 0.1
  const standings = grow + surge - EARLY
  const end = Math.max(total + COUNT_UP, standings + cut + ROWS_IN)
  return { strikes, runnerUp, grow, total, standings, end }
}

/** A duration as the stylesheet reports it, which a build may write as `.32s` or `320ms`. */
export function secondsOf(written: string): number {
  const text = written.trim()
  return text.endsWith('ms') ? parseFloat(text) / 1000 : parseFloat(text)
}

/** The four numbers of a `cubic-bezier()`. */
export const bezierOf = (written: string): number[] =>
  written.slice(written.indexOf('(') + 1, written.lastIndexOf(')')).split(',').map(Number)
