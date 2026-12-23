// When each part of the finale comes (DESIGN.md, Effects, "Champion's poster"), in seconds. It is
// all numbers: what is moved is for finale.ts.
import { BEATS } from './timing'

type Part = { at: number; duration: number }

export type FinalePlan = {
  /** The columns that drop, by their place from the left, the last rank first. */
  drops: (Part & { place: number })[]
  /** The champion's column takes the screen. */
  sweep: Part
  /** The name in rows: when the first comes in, and how long after it each other. */
  rows: { at: number; apart: number }
  /** The rows run together. */
  merge: Part
  /** The one name grows out of them. */
  name: Part
  total: Part
  standings: Part & { apart: number }
  end: number
}

/** The `k`th drop, from 0: each comes sooner after the one before it, and falls faster. */
const fall = (k: number) => Math.max(0.24, 0.42 - 0.04 * k)
const until = (k: number) => Math.max(0.12, 0.34 - 0.07 * k)

export function planFinale(
  players: number,
  champions: number,
  { step, travel }: { step: number; travel: number },
): FinalePlan {
  // The last two stand, or all who share the first rank.
  const standing = Math.min(players, Math.max(2, champions))
  let at = 0
  const drops = Array.from({ length: players - standing }, (_, k) => {
    const drop = { place: players - 1 - k, at, duration: fall(k) }
    at += until(k)
    return drop
  })
  const last = drops.at(-1)
  const down = last ? last.at + last.duration : 0
  // A lone column has nothing to stand beside, and is seen for a moment.
  const sweep = { at: down + (players > 1 ? BEATS.hold : step), duration: travel }
  const rows = { at: sweep.at + sweep.duration, apart: BEATS.row }
  const merge = { at: rows.at + BEATS.rows, duration: step }
  const name = { at: merge.at + merge.duration, duration: step }
  const total = { at: name.at, duration: BEATS.roll }
  const standings = { at: merge.at + BEATS.standings, apart: BEATS.standing, duration: step }
  const end = Math.max(
    total.at + total.duration,
    standings.at + (players - 1) * standings.apart + standings.duration,
  )
  return { drops, sweep, rows, merge, name, total, standings, end }
}
