// What a settle has to play on the Scoreboard, and when (DESIGN.md, Effects): read from the
// snapshot before and the one after, and nothing else.
import type { Snapshot, Standing } from '@/match/model'
import { BEATS } from './timing'

export type Beat = { at: number; duration: number }
/** A player who changes blocks, from one place counted from the left to another, and when. */
export type Move = { id: string; at: number; from: number; to: number }

export type Plan = {
  /** Players whose total changed. */
  rolled: string[]
  /** Players whose rank changed. */
  ranked: string[]
  renamed: string[]
  joined: string[]
  left: string[]
  /** Those who pass others, the longest climb first: each comes forward and goes over the rest. */
  climbers: Move[]
  /** Those whom they pass, in the order in which a climber reaches them. */
  pushed: Move[]
  /** The totals roll. */
  roll: Beat | null
  /** Players change blocks, and a block opens or closes. */
  pass: Beat | null
  /** A line takes another size, or a new name runs in. */
  shape: Beat | null
  /** When the blocks that stand still and change their ground fill, for a `step`. */
  fill: number | null
  duration: number
}

const leaders = (rows: Standing[]) => rows.map((row) => row.rank === 1).join()

/**
 * `step` and `travel` are the motion tokens. `reshaped` says that something is drawn at another size
 * or width in the two pictures, which only the screen knows.
 */
export function planSettle(
  from: Snapshot,
  to: Snapshot,
  { step, travel, reshaped = false }: { step: number; travel: number; reshaped?: boolean },
): Plan {
  const was = new Map(from.standings.map((row, place) => [row.id, { ...row, place }]))
  const is = new Set(to.standings.map((row) => row.id))
  const kept = to.standings.filter((row) => was.has(row.id))
  const changed = (part: 'total' | 'rank' | 'name') =>
    kept.filter((row) => was.get(row.id)![part] !== row[part]).map((row) => row.id)
  const rolled = changed('total')
  const ranked = changed('rank')
  const renamed = changed('name')
  const joined = to.standings.filter((row) => !was.has(row.id)).map((row) => row.id)
  const left = from.standings.filter((row) => !is.has(row.id)).map((row) => row.id)
  const setChanged = joined.length > 0 || left.length > 0

  const roll = rolled.length ? { at: 0, duration: BEATS.roll } : null
  // What moves starts while the totals still roll.
  const lead = roll ? BEATS.lead : 0

  const order = from.standings.map((row) => row.id).filter((id) => is.has(id))
  const climbs = kept
    .map((row, place) => ({ id: row.id, by: order.indexOf(row.id) - place }))
    .filter((climb) => climb.by > 0)
    .sort((a, b) => b.by - a.by)

  const places = new Map(to.standings.map((row, place) => [row.id, place]))
  const moveOf = (id: string, at: number) => ({
    id,
    at,
    from: was.get(id)!.place,
    to: places.get(id)!,
  })
  // Where a block opens or closes, the blocks themselves move, and nobody goes over another.
  // Otherwise the climbers start one after another, within the time the settle leaves for it.
  const gap = climbs.length > 1 ? Math.min(BEATS.apart, BEATS.spread / (climbs.length - 1)) : 0
  const climbers = setChanged ? [] : climbs.map(({ id }, i) => moveOf(id, lead + i * gap))
  const pushed = setChanged
    ? []
    : kept
        .filter((row) => places.get(row.id)! > was.get(row.id)!.place)
        .map((row) => {
          const own = moveOf(row.id, lead)
          // A wave: each is pushed as the edge of the first climber to pass it arrives.
          const reached = climbers
            .filter((climber) => climber.from > own.from && climber.to < own.to)
            .map((climber) => climber.at + (climber.from - 1 - own.from) * BEATS.wave)
          return reached.length ? { ...own, at: Math.min(...reached) } : own
        })
        .sort((a, b) => a.at - b.at)

  const moves = climbs.length > 0
  const pass =
    moves || setChanged ? { at: lead, duration: moves ? travel : step } : (null as Beat | null)
  const shape = reshaped
    ? { at: pass?.at ?? lead, duration: step }
    : renamed.length
      ? { at: 0, duration: step }
      : null
  const fill =
    setChanged || leaders(from.standings) !== leaders(to.standings)
      ? // With the last third of the pass.
        pass
        ? pass.at + (pass.duration * 2) / 3
        : lead
      : null

  const ends = [
    roll ? roll.duration : 0,
    pass ? pass.at + pass.duration : 0,
    shape ? shape.at + shape.duration : 0,
    fill === null ? 0 : fill + step,
    // A climber's block takes its new ground with the last third of its way, for a step.
    ...climbers.map((climber) => climber.at + Math.max(travel, (travel * 2) / 3 + step)),
    ...pushed.map((move) => move.at + step),
  ]

  return {
    rolled,
    ranked,
    renamed,
    joined,
    left,
    climbers,
    pushed,
    roll,
    pass,
    shape,
    fill,
    duration: Math.max(...ends),
  }
}
