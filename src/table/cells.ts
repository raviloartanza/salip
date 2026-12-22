import type { Match } from '@/match/model'

/** One score on the Table. `round` counts from 1. */
export type Cell = { playerId: string; round: number }

/**
 * The one score that Tab reaches: the last active one, or else the first empty one of the first
 * round that has one. `order` is the order of the rows.
 */
export function tabStop(match: Match, order: string[], last: Cell | null): Cell {
  const players = new Map(match.players.map((player) => [player.id, player]))
  if (last && players.has(last.playerId) && last.round <= match.roundCount) return last
  for (let round = 1; round <= match.roundCount; round++) {
    const playerId = order.find((id) => players.get(id)?.scores[round - 1] === null)
    if (playerId) return { playerId, round }
  }
  return { playerId: order[0], round: 1 }
}
