// Snapshots for the Scoreboard's tests, built the way the application builds them.
import { addPlayer, createMatch, renamePlayer, setScore } from '@/match/match'
import type { Match, Snapshot } from '@/match/model'
import { takeSnapshot } from '@/match/standings'

/** A match of the named players, with the given scores from round 1 on. */
export function matchOf(
  rows: Record<string, (number | null)[]>,
  change: Partial<Match> = {},
): Match {
  const names = Object.keys(rows)
  let match = createMatch([names[0], names[1] ?? 'spare'])
  if (names.length === 1) match = { ...match, players: [match.players[0]] }
  for (const id of names.slice(2)) match = addPlayer(match, id)
  for (const [id, scores] of Object.entries(rows)) {
    match = renamePlayer(match, id, id)
    scores.forEach((score, index) => (match = setScore(match, id, index + 1, score)))
  }
  return { ...match, ...change }
}

export const snapshotOf = (
  rows: Record<string, (number | null)[]>,
  change: Partial<Match> = {},
  before: Snapshot | null = null,
): Snapshot => takeSnapshot(matchOf(rows, change), before)
