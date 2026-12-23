// The one current match of this browser: applies the changes of `@/match`, saves each, keeps what
// each took the place of for Undo, and tells the interface. It holds no scoring rules.
import { createMatch, setScore } from '@/match/match'
import type { Match, Snapshot } from '@/match/model'
import { sameSnapshot, takeSnapshot } from '@/match/standings'
import { parseMatch } from '@/match/validate'

export const MATCH_KEY = 'salip.match'
export const BROKEN_KEY = 'salip.match.broken'
export const CHANNEL_NAME = 'salip.match'
/** How many changes Undo can take back (PRD, FR-28). */
const STEPS = 50

/** The part of `BroadcastChannel` that the store uses. */
export type Channel = {
  postMessage(message: unknown): void
  onmessage: ((event: MessageEvent) => void) | null
}

export type StoreState = {
  match: Match
  /** As of the last settle or the last change that takes effect at once. */
  snapshot: Snapshot
  /** The one before, for the motion from one to the other. */
  previous: Snapshot | null
  /** How often scores have settled since the page opened. */
  settles: number
  /** A new match, because none was stored. */
  fresh: boolean
  /** False when the browser refuses to save. */
  saved: boolean
  /** A stored match could not be read, and was set aside under `BROKEN_KEY`. */
  setAside: boolean
  /** There is a change that Undo can take back. */
  canUndo: boolean
  /** How often one was taken back: what is being written then starts over. */
  undos: number
}

export type MatchStore = {
  getState(): StoreState
  subscribe(listener: () => void): () => void
  /**
   * A change that takes effect at once: a name, the players, the rounds, the win rule. Changes that
   * name the same `edit`, as the keys of one name do, are one step for Undo.
   */
  change(change: (match: Match) => Match, edit?: string): void
  /**
   * Saved at once, and in the totals at the next settle. All that is typed into one score is one
   * step for Undo, until it is confirmed.
   */
  setScore(playerId: string, round: number, score: number | null): void
  settle(): void
  /** What was being typed is confirmed: the next keystroke starts a new step. */
  endEdit(): void
  /** Takes back the newest change. That is a change like any other, and it settles. */
  undo(): void
}

/**
 * What one tab tells the others. The browser's `storage` event cannot say that a settle happened,
 * because a settle stores nothing, so the tabs talk over a channel of their own.
 */
type Kind = 'score' | 'change' | 'undo' | 'settle'

export function createStore({
  storage,
  channel,
  newId,
  firstIds,
}: {
  storage: Storage
  channel: Channel | null
  newId: () => string
  /** The two players of a first match, where they must be known before the store is there. */
  firstIds?: [string, string]
}): MatchStore {
  const listeners = new Set<() => void>()
  let setAside = false
  /** The matches before the newest changes, the newest last. In memory only. */
  let steps: Match[] = []
  /** The field whose keys are still going into the newest step. */
  let editing: string | null = null
  let state = load()

  function load(): StoreState {
    const stored = read()
    const match = stored ?? createMatch(firstIds ?? [newId(), newId()])
    return {
      match,
      snapshot: takeSnapshot(match),
      previous: null,
      settles: 0,
      fresh: !stored,
      saved: true,
      setAside,
      canUndo: false,
      undos: 0,
    }
  }

  function read(): Match | null {
    try {
      const raw = storage.getItem(MATCH_KEY)
      if (raw === null) return null
      const match = parse(raw)
      if (!match) {
        // Before the writes, which a full storage refuses.
        setAside = true
        storage.setItem(BROKEN_KEY, raw)
        storage.removeItem(MATCH_KEY)
      }
      return match
    } catch {
      // Storage is blocked. The new match lives as long as the page.
      return null
    }
  }

  function parse(raw: string): Match | null {
    try {
      return parseMatch(JSON.parse(raw))
    } catch {
      return null
    }
  }

  function save(match: Match): boolean {
    try {
      storage.setItem(MATCH_KEY, JSON.stringify(match))
      return true
    } catch {
      return false
    }
  }

  /** `next` with a new snapshot, or `next` itself when nothing the panels show has moved. */
  function renewed(next: StoreState, settled: boolean): StoreState {
    const snapshot = takeSnapshot(next.match)
    if (sameSnapshot(snapshot, next.snapshot)) return next
    return {
      ...next,
      snapshot,
      previous: next.snapshot,
      settles: next.settles + (settled ? 1 : 0),
    }
  }

  function publish(next: StoreState) {
    if (next === state) return false
    state = next
    listeners.forEach((listener) => listener())
    return true
  }

  /** Keeps the match that `next` takes the place of, unless the same edit goes on. */
  function remember(next: Match, edit: string | undefined) {
    if (edit === undefined || edit !== editing) {
      steps = [...steps, state.match].slice(-STEPS)
      editing = edit ?? null
    } else if (JSON.stringify(next) === JSON.stringify(steps.at(-1))) {
      // The edit ends where it began, so there is nothing to take back.
      steps.pop()
      editing = null
    }
  }

  function apply(kind: Exclude<Kind, 'settle'>, match: Match) {
    const next = {
      ...state,
      match,
      saved: save(match),
      canUndo: steps.length > 0,
      undos: state.undos + (kind === 'undo' ? 1 : 0),
    }
    // A score waits for its settle. What is taken back settles at once, and counts as one.
    publish(kind === 'score' ? next : renewed(next, kind === 'undo'))
    channel?.postMessage({ kind, match })
  }

  function make(kind: 'score' | 'change', match: Match, edit: string | undefined) {
    if (match === state.match) return
    remember(match, edit)
    apply(kind, match)
  }

  if (channel) {
    channel.onmessage = ({ data }) => {
      const { kind, match: sent } = (data ?? {}) as { kind?: unknown; match?: unknown }
      const match = parseMatch(sent)
      if (!match) return
      // What another tab changed is not this list's to take back.
      if (kind !== 'settle') {
        steps = []
        editing = null
      }
      // The sender has saved it already.
      const next = {
        ...state,
        match,
        canUndo: steps.length > 0,
        undos: state.undos + (kind === 'undo' ? 1 : 0),
      }
      publish(kind === 'score' ? next : renewed(next, kind === 'settle' || kind === 'undo'))
    }
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    change: (change, edit) => make('change', change(state.match), edit),
    setScore: (playerId, round, score) =>
      make('score', setScore(state.match, playerId, round, score), `score ${playerId} ${round}`),
    settle() {
      if (publish(renewed(state, true))) {
        channel?.postMessage({ kind: 'settle', match: state.match })
      }
    },
    endEdit: () => void (editing = null),
    undo() {
      const match = steps.pop()
      if (!match) return
      editing = null
      apply('undo', match)
    },
  }
}

/** An identifier for a new player. It has only to differ from the others of its match. */
export const newId = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
