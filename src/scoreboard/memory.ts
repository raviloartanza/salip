import type { Snapshot } from '@/match/model'

/** The snapshot that was last on the screen. It outlives the Scoreboard that showed it. */
export type Memory = {
  get(): Snapshot | null
  set(snapshot: Snapshot): void
}

export function createMemory(): Memory {
  let shown: Snapshot | null = null
  return {
    get: () => shown,
    set: (snapshot) => void (shown = snapshot),
  }
}
