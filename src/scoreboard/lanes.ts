// What a lane says and how long it is, and what a view of the Scoreboard has to play. All of it is
// read from snapshots: totals and ranks come from `@/match` only.
import type { Snapshot, Standing } from '@/match/model'
import { sameSnapshot } from '@/match/standings'

/**
 * How far behind the leader each lane is, from 0 (level) to 1 (last). The stylesheet turns it into
 * a length, because the shortest lane differs from the laptop to the phone.
 */
export function behind(standings: Standing[]): number[] {
  const leader = standings[0].total
  // The standings are in rank order under either win rule, so the last one is the furthest.
  const spread = Math.abs(leader - standings[standings.length - 1].total)
  return standings.map((row) => (spread === 0 ? 0 : Math.abs(leader - row.total) / spread))
}

export type View =
  | { play: 'grid-start' }
  | { play: 'nothing' }
  | { play: 'settle'; from: Snapshot }

/** From the snapshot the Scoreboard last showed to the current one, however much lies between. */
export function viewOf(shown: Snapshot | null, current: Snapshot): View {
  if (!shown) return { play: 'grid-start' }
  return sameSnapshot(shown, current) ? { play: 'nothing' } : { play: 'settle', from: shown }
}

/**
 * Each player's change of total between two snapshots, those that moved. A snapshot's own `change`
 * counts from the settle before, which need not be what was last on the screen.
 */
export function changes(from: Snapshot, to: Snapshot): Map<string, number> {
  const before = new Map(from.standings.map((row) => [row.id, row.total]))
  return new Map(
    to.standings.flatMap((row): [string, number][] => {
      const moved = row.total - (before.get(row.id) ?? row.total)
      return moved === 0 ? [] : [[row.id, moved]]
    }),
  )
}

/** Whether scores settled between two snapshots, and not only a name or a win rule changed. */
export const settled = (from: Snapshot, to: Snapshot): boolean =>
  from.round.last !== to.round.last || changes(from, to).size > 0

export function roundLabel({ last, count }: Snapshot['round']): string {
  const digits = Math.max(2, String(count).length)
  const pad = (round: number) => String(round).padStart(digits, '0')
  return `Round ${pad(last)}/${pad(count)}`
}
