// What the effects read of the motion tokens (DESIGN.md, Motion), which the stylesheet defines.

/** All that is left of the motion under the reduced-motion preference, in seconds. */
export const FADE = 0.15

/** A duration as the stylesheet reports it, which a build may write as `.3s` or `300ms`. */
export function secondsOf(written: string): number {
  const text = written.trim()
  return text.endsWith('ms') ? parseFloat(text) / 1000 : parseFloat(text)
}

/** The four numbers of a `cubic-bezier()`. */
export const bezierOf = (written: string): number[] =>
  written.slice(written.indexOf('(') + 1, written.lastIndexOf(')')).split(',').map(Number)

/**
 * The times that `DESIGN.md` (Effects) gives its effects beside the tokens, in seconds. `step` and
 * `travel` are tokens, read from the stylesheet.
 */
export const BEATS = {
  /** The totals roll. */
  roll: 0.5,
  /** When the players begin to change blocks, while the totals still roll. */
  lead: 0.25,
  /** Between two climbers, and the most that they are apart in all. */
  apart: 0.06,
  spread: 0.18,
  /** Between two players whom a climber reaches. */
  wave: 0.04,
  /** Between two letters of a name that rolls in. */
  letters: 0.024,
  /** Between two lines in the change of window, from the leader on. */
  window: 0.03,
  /** Between two blocks in their first rise. */
  rise: 0.06,
  /** The finale: the last two stand for this long. */
  hold: 0.6,
  /** How long the champion's name stays in rows, and between two rows that come in. */
  rows: 1.4,
  row: 0.07,
  /** Between the rows that run together and the standings that step in, and between two of them. */
  standings: 0.69,
  standing: 0.06,
} as const
