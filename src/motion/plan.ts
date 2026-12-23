// What a settle has to play on the Scoreboard, and when (DESIGN.md, Effects): read from the
// snapshot before and the one after, and nothing else.
import type { Snapshot, Standing } from '@/match/model'
import { BEATS } from './timing'

export type Beat = { at: number; duration: number }

export type Plan = {
  /** Players whose total changed. */
  rolled: string[]
  /** Players whose rank changed. */
  ranked: string[]
  renamed: string[]
  joined: string[]
  left: string[]
  /** Players who pass others, the longest climb first, each with its start inside the pass. */
  climbers: { id: string; delay: number }[]
  /** Each block of the accent, from a column to a column. `null` is the left edge of the screen. */
  blocks: { from: string | null; to: string | null }[]
  /** The totals roll. */
  roll: Beat | null
  /** The columns change places, and one opens or closes. */
  pass: Beat | null
  /** The accent crosses, and the columns take their new widths. */
  take: Beat | null
  duration: number
}

const leads = (rows: Standing[]) => rows.filter((row) => row.rank === 1).map((row) => row.id)

/** A block leaves every column that loses the accent, and one reaches every column that gains it. */
function blocksOf(before: string[], after: string[]): Plan['blocks'] {
  const losses = before.filter((id) => !after.includes(id))
  const gains = after.filter((id) => !before.includes(id))
  // Splits off one that keeps the accent, or merges into it.
  const stays = after.find((id) => before.includes(id))
  return Array.from({ length: Math.max(losses.length, gains.length) }, (_, i) => ({
    from: losses[i] ?? stays ?? losses[0] ?? null,
    to: gains[i] ?? stays ?? gains[0] ?? null,
  }))
}

/**
 * `step` and `travel` are the motion tokens. `reshaped` says that something is drawn at another size
 * or width in the two pictures, which only the screen knows.
 */
export function planSettle(
  from: Snapshot,
  to: Snapshot,
  { step, travel, reshaped = false }: { step: number; travel: number; reshaped?: boolean },
): Plan {
  const was = new Map(from.standings.map((row) => [row.id, row]))
  const is = new Map(to.standings.map((row) => [row.id, row]))
  const kept = to.standings.filter((row) => was.has(row.id))
  const rolled = kept.filter((row) => was.get(row.id)!.total !== row.total).map((row) => row.id)
  const ranked = kept.filter((row) => was.get(row.id)!.rank !== row.rank).map((row) => row.id)
  const renamed = kept.filter((row) => was.get(row.id)!.name !== row.name).map((row) => row.id)
  const joined = to.standings.filter((row) => !was.has(row.id)).map((row) => row.id)
  const left = from.standings.filter((row) => !is.has(row.id)).map((row) => row.id)

  const order = from.standings.map((row) => row.id).filter((id) => is.has(id))
  const climbs = kept
    .map((row, place) => ({ id: row.id, by: order.indexOf(row.id) - place }))
    .filter((climb) => climb.by > 0)
    .sort((a, b) => b.by - a.by)
  // They start one after another, all within the time the settle leaves for it.
  const gap = climbs.length > 1 ? Math.min(BEATS.apart, BEATS.spread / (climbs.length - 1)) : 0
  const climbers = climbs.map(({ id }, i) => ({ id, delay: i * gap }))
  const blocks = blocksOf(leads(from.standings), leads(to.standings))

  const roll = rolled.length ? { at: 0, duration: BEATS.roll } : null
  const after = (beat: Beat | null) => (beat ? beat.at + beat.duration : 0)
  let pass: Beat | null = null
  if (climbers.length) {
    pass = { at: after(roll), duration: travel + climbers.at(-1)!.delay }
  } else if (joined.length || left.length) {
    pass = { at: after(roll), duration: step }
  }
  const moves = blocks.length > 0 || reshaped
  const take =
    moves || renamed.length
      ? {
          // With the last third of the pass.
          at: pass ? pass.at + (pass.duration * 2) / 3 : after(roll),
          duration: moves ? travel : step,
        }
      : null

  return {
    rolled,
    ranked,
    renamed,
    joined,
    left,
    climbers,
    blocks,
    roll,
    pass,
    take,
    duration: Math.max(after(roll), after(pass), after(take)),
  }
}
