// What a view of the Scoreboard has to play. All of it is read from snapshots: totals and ranks come
// from `@/match` only.
import type { Snapshot } from '@/match/model'
import { sameSnapshot } from '@/match/standings'

export type View =
  | { play: 'rise' }
  | { play: 'nothing' }
  | { play: 'settle'; from: Snapshot }
  | { play: 'finale' }
  | { play: 'reopen' }
  /** An ended match has taken its place: its last picture, and whatever still plays stops. */
  | { play: 'replaced' }

/** Another match has taken the place of one whose players it has none of. */
export function sameMatch(before: Snapshot, after: Snapshot): boolean {
  const ids = new Set(before.standings.map((row) => row.id))
  return after.standings.some((row) => ids.has(row.id))
}

/** From the snapshot the Scoreboard last showed to the current one, however much lies between. */
export function viewOf(shown: Snapshot | null, current: Snapshot): View {
  const ended = current.status === 'ended'
  // A view that opens on an ended match gets its last picture at once.
  if (!shown) return ended ? { play: 'nothing' } : { play: 'rise' }
  if (sameSnapshot(shown, current)) return { play: 'nothing' }
  if (!sameMatch(shown, current)) return ended ? { play: 'replaced' } : { play: 'rise' }
  if (shown.status === 'ended') return ended ? { play: 'nothing' } : { play: 'reopen' }
  return ended ? { play: 'finale' } : { play: 'settle', from: shown }
}

/** Whether scores settled between two snapshots, and not only a name or a win rule changed. */
export function settled(from: Snapshot, to: Snapshot): boolean {
  const before = new Map(from.standings.map((row) => [row.id, row.total]))
  if (to.standings.some((row) => row.total !== (before.get(row.id) ?? row.total))) return true
  // A first score of 0 moves no total, and ranks everyone.
  const ranked = (snapshot: Snapshot) => snapshot.standings.some((row) => row.rank !== null)
  return ranked(from) !== ranked(to)
}
