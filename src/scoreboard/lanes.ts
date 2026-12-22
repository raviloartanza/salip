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
  | { play: 'finale' }
  | { play: 'reopen' }
  /** An ended match has taken its place: its last picture, and whatever still plays stops. */
  | { play: 'replaced' }

/** From the snapshot the Scoreboard last showed to the current one, however much lies between. */
export function viewOf(shown: Snapshot | null, current: Snapshot): View {
  const ended = current.status === 'ended'
  // A view that opens on an ended match gets its last picture at once.
  if (!shown) return ended ? { play: 'nothing' } : { play: 'grid-start' }
  if (sameSnapshot(shown, current)) return { play: 'nothing' }
  // Another match has taken its place: its players are all new.
  const before = new Set(shown.standings.map((row) => row.id))
  if (!current.standings.some((row) => before.has(row.id))) {
    return ended ? { play: 'replaced' } : { play: 'grid-start' }
  }
  if (shown.status === 'ended') return ended ? { play: 'nothing' } : { play: 'reopen' }
  return ended ? { play: 'finale' } : { play: 'settle', from: shown }
}

/**
 * The groups that the finale sends off, one after another: from the last rank up, the players of a
 * rank together. The champions stay. Where there is one champion, the group behind them is held
 * back with them, and leaves alone after the hold.
 */
export function finaleOrder(standings: Standing[]): { early: string[][]; last: string[] } {
  const groups: Standing[][] = []
  for (const row of standings) {
    if (row.rank === 1) continue
    if (groups.at(-1)?.[0].rank === row.rank) groups.at(-1)!.push(row)
    else groups.push([row])
  }
  const early = groups.reverse().map((group) => group.map((row) => row.id))
  const alone = standings.filter((row) => row.rank === 1).length === 1
  return { early, last: (alone && early.pop()) || [] }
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
