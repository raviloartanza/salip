// The Data Model of docs/ARCHITECTURE.md and the limits of the PRD (FR-01 to FR-07).

export type WinRule = 'highest' | 'lowest'
export type MatchStatus = 'live' | 'ended'

export type Player = {
  id: string
  name: string
  /** One entry per round, null = empty. */
  scores: (number | null)[]
}

export type Match = {
  version: 1
  name: string
  winRule: WinRule
  status: MatchStatus
  roundCount: number
  /** In the order they were added. */
  players: Player[]
}

export type Standing = {
  id: string
  name: string
  total: number
  /** Null for everyone until the match holds a score. */
  rank: number | null
  /** The difference of the total from the snapshot before. */
  change: number
}

/** What the Scoreboard draws, and all that a share sends. */
export type Snapshot = {
  version: 1
  name: string
  winRule: WinRule
  status: MatchStatus
  /** `last` is the last round holding a score, 0 = none. */
  round: { last: number; count: number }
  standings: Standing[]
}

export const LIMITS = {
  matchName: 60,
  playerName: 24,
  players: 16,
  rounds: 100,
  startRounds: 20,
  score: 99_999,
  id: 64,
} as const

/** The furthest a total, or a change of one, can be from 0. */
export const MAX_TOTAL = LIMITS.rounds * LIMITS.score
