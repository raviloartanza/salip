// The viewer's side of a share (docs/ARCHITECTURE.md, Data Flow: Watch). It listens, checks every
// snapshot, and connects anew by itself.
import type { Snapshot } from '@/match/model'
import { sameSnapshot } from '@/match/standings'
import { parseSnapshot } from '@/match/validate'
import { parseShareId } from './id'

/** How long a link that was live may be unknown, or full, before that is said. */
const PATIENCE_MS = 120_000
/** Under 10 s, so that standings are back that soon after the connection is (NFR-04). */
const LONGEST_WAIT_MS = 8_000

export type ViewerState = {
  status: 'connecting' | 'live' | 'reconnecting' | 'ended' | 'not-live' | 'full'
  /** The last one received, kept while reconnecting. */
  snapshot: Snapshot | null
  /** The one before, for the motion from one to the other. */
  previous: Snapshot | null
}

export type Viewer = {
  getState(): ViewerState
  subscribe(listener: () => void): () => void
  close(): void
}

/** The part of `EventSource` that a viewer uses. */
type Stream = {
  addEventListener(type: string, listener: (event: Event) => void): void
  close(): void
}

export type ViewerEnvironment = {
  EventSource: new (url: string) => Stream
  /** Hears `online` and `offline`. */
  window: EventTarget
  document: EventTarget & { visibilityState: DocumentVisibilityState }
}

export function watchShare(
  id: string,
  { EventSource, window, document }: ViewerEnvironment = globalThis,
): Viewer {
  const url = `/api/shares/${parseShareId(id) ?? encodeURIComponent(id)}`
  const listeners = new Set<() => void>()
  let state: ViewerState = { status: 'connecting', snapshot: null, previous: null }
  let stream: Stream | null = null
  let retry: ReturnType<typeof setTimeout> | undefined
  let failures = 0
  /** When a link that was live first turned out unknown, or full. */
  let goneSince: number | null = null
  /** Nothing more is to be expected, or nobody is listening. */
  let over = false

  function publish(next: ViewerState) {
    const { status, snapshot, previous } = state
    state = next
    if (next.status === status && next.snapshot === snapshot && next.previous === previous) return
    listeners.forEach((listener) => listener())
  }

  function disconnect() {
    clearTimeout(retry)
    stream?.close()
    stream = null
  }

  function connect() {
    disconnect()
    const opened = new EventSource(url)
    stream = opened
    // A stream that was given up may still have an event on its way.
    const on = (name: string, hear: (event: Event) => void) =>
      opened.addEventListener(name, (event) => stream === opened && hear(event))
    on('snapshot', (event) => show((event as MessageEvent<string>).data))
    on('ended', () => finish('ended'))
    on('unknown', () => gone('not-live'))
    on('full', () => gone('full'))
    on('error', again)
  }

  function show(data: string) {
    const snapshot = read(data)
    if (!snapshot) return
    failures = 0
    goneSince = null
    // The same standings after a new connection are no change to set in motion.
    if (state.snapshot && sameSnapshot(state.snapshot, snapshot)) {
      publish({ ...state, status: 'live' })
    } else publish({ status: 'live', snapshot, previous: state.snapshot })
  }

  function read(data: string): Snapshot | null {
    try {
      return parseSnapshot(JSON.parse(data))
    } catch {
      return null
    }
  }

  function finish(status: 'ended' | 'not-live' | 'full') {
    over = true
    disconnect()
    publish({ ...state, status })
  }

  /** The operator's next update may bring back a link that was live. */
  function gone(status: 'not-live' | 'full') {
    if (!state.snapshot) return finish(status)
    goneSince ??= Date.now()
    if (Date.now() - goneSince >= PATIENCE_MS) return finish(status)
    again()
  }

  const lost = () =>
    publish({ ...state, status: state.snapshot ? 'reconnecting' : 'connecting' })

  function again() {
    disconnect()
    lost()
    retry = setTimeout(connect, Math.min(1000 * 2 ** failures++, LONGEST_WAIT_MS))
  }

  /** The connection may be dead without a sign of it: a new one gets the standings at once. */
  function anew() {
    if (over) return
    failures = 0
    connect()
  }

  const onOffline = () => {
    if (!over) again()
  }
  const onVisibility = () => {
    if (document.visibilityState === 'visible') anew()
  }
  window.addEventListener('online', anew)
  window.addEventListener('offline', onOffline)
  document.addEventListener('visibilitychange', onVisibility)
  connect()

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    close() {
      over = true
      disconnect()
      window.removeEventListener('online', anew)
      window.removeEventListener('offline', onOffline)
      document.removeEventListener('visibilitychange', onVisibility)
      listeners.clear()
    },
  }
}
