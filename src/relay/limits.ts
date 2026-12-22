// Every limit of docs/SECURITY.md (Input Validation). The browser's side of a share reads the life
// of one from here too, so this file imports nothing.
const MINUTE = 60_000
const HOUR = 60 * MINUTE

export const LIMITS = {
  /** Per visitor. */
  newShares: { count: 10, windowMs: HOUR },
  /** Per share. */
  updates: { count: 60, windowMs: MINUTE },
  snapshotBytes: 8 * 1024,
  /** Per visitor. */
  streamsOpened: { count: 60, windowMs: MINUTE },
  streamsPerVisitor: 60,
  viewersPerShare: 30,
  shares: 500,
  streams: 2_000,
  /** Without a change to what the Scoreboard shows. */
  shareLifeMs: 6 * HOUR,
  /** What may wait for a viewer that does not read. */
  viewerBacklogBytes: 64 * 1024,
  /** How many visitors, or shares, a rate limit remembers. */
  rateKeys: 10_000,
} as const

/** A silent stream is ended by Cloudflare after 125 seconds (docs/research/live-updates.md). */
export const KEEP_ALIVE_MS = 25_000
