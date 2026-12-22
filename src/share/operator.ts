// The operator's side of a share (docs/ARCHITECTURE.md, Data Flow: Start a share, Update, Stop). It
// sends one request at a time, and only the latest snapshot waits for its turn.
import type { Snapshot } from '@/match/model'
import { sameSnapshot } from '@/match/standings'
import { parseSnapshot } from '@/match/validate'
import { SHARE_ID } from '@/relay/id'
import { LIMITS } from '@/relay/limits'
import { newKey, shareIdOf } from './id'

export const SHARE_KEY = 'salip.share'
const HEARTBEAT_MS = 60_000
const TIMEOUT_MS = 10_000
const LONGEST_WAIT_MS = 10_000

export type ShareState =
  | { status: 'off' }
  | { status: 'starting' }
  | { status: 'live' | 'reconnecting'; id: string }
  /** Stopped here, and the server has not heard of it: the link still opens there. */
  | { status: 'stopping' }
  | { status: 'refused'; reason: 'rate' | 'full' }

export type Share = {
  getState(): ShareState
  subscribe(listener: () => void): () => void
  /** Does nothing while a share runs. */
  start(snapshot: Snapshot): Promise<void>
  /** Call it with every snapshot of the store; one that shows the same is not sent. */
  update(snapshot: Snapshot): void
  stop(): void
  /** Releases the timers and listeners. The share goes on, and a new `createShare` takes it up. */
  close(): void
}

export type ShareEnvironment = {
  fetch: typeof fetch
  storage: Storage
  /** Hears `online`, `offline`, and `storage`. */
  window: EventTarget
  document: EventTarget & { visibilityState: DocumentVisibilityState }
}

/** What `salip.share` holds, so that a reload goes on with the same share. */
type Remembered = {
  key: string
  id: string
  /** What the share shows, and when that last changed: 6 hours without a change end it. */
  shown: Snapshot
  changedAt: number
  /** Stopped here, and not yet at the server. */
  stopping: boolean
}

function parseRemembered(raw: string): Remembered | null {
  try {
    const { key, id, shown, changedAt, stopping } = JSON.parse(raw)
    const snapshot = parseSnapshot(shown)
    if (!/^[0-9a-f]{64}$/.test(key) || !SHARE_ID.test(id) || !snapshot) return null
    if (!Number.isFinite(changedAt) || typeof stopping !== 'boolean') return null
    return { key, id, shown: snapshot, changedAt, stopping }
  } catch {
    return null
  }
}

/** A browser that blocks storage throws on the word itself. */
function browser(): ShareEnvironment {
  let storage: Storage
  try {
    storage = window.localStorage
  } catch {
    storage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('Storage is blocked')
      },
      removeItem: () => {},
    } as unknown as Storage
  }
  return { fetch: (input, init) => window.fetch(input, init), storage, window, document }
}

export function createShare({
  fetch,
  storage,
  window,
  document,
}: ShareEnvironment = browser()): Share {
  const listeners = new Set<() => void>()
  let state: ShareState = { status: 'off' }
  /** The share that runs. */
  let share: Remembered | null = null
  /** False when the browser refuses to save: memory is then all there is. */
  let saved = true
  /** Whether the snapshot has to be sent. */
  let due = false
  let sending = false
  let failures = 0
  let retry: ReturnType<typeof setTimeout> | undefined
  let heartbeat: ReturnType<typeof setInterval> | undefined
  /** The snapshot last given, for the start that is making its key. */
  let latest: Snapshot
  /** Counts starts and stops, so that a start that was stopped meanwhile gives up. */
  let turn = 0
  let closed = false

  function publish(next: ShareState) {
    if (JSON.stringify(next) === JSON.stringify(state)) return
    state = next
    listeners.forEach((listener) => listener())
  }

  function read(): Remembered | null {
    try {
      const raw = storage.getItem(SHARE_KEY)
      if (raw === null) return null
      const remembered = parseRemembered(raw)
      if (!remembered) storage.removeItem(SHARE_KEY)
      return remembered
    } catch {
      return null
    }
  }

  function save() {
    try {
      storage.setItem(SHARE_KEY, JSON.stringify(share))
      saved = true
    } catch {
      saved = false
    }
  }

  function stopWaiting() {
    clearTimeout(retry)
    retry = undefined
    failures = 0
  }

  /** The heartbeat runs only while the page is visible. */
  function beat() {
    clearInterval(heartbeat)
    if (!share || document.visibilityState !== 'visible') return
    heartbeat = setInterval(() => {
      due = true
      pump()
    }, HEARTBEAT_MS)
  }

  /** There is no share any more. */
  function drop(next: ShareState) {
    share = null
    due = false
    stopWaiting()
    clearInterval(heartbeat)
    try {
      storage.removeItem(SHARE_KEY)
    } catch {
      // Blocked: nothing was saved either.
    }
    publish(next)
  }

  /** Takes up a share: the one of before a reload, or one that another tab started. */
  function takeUp(remembered: Remembered) {
    share = remembered
    due = true
    stopWaiting()
    publish(
      remembered.stopping
        ? { status: 'stopping' }
        : { status: 'reconnecting', id: remembered.id },
    )
    beat()
    pump()
  }

  /** What is remembered counts: another tab may have started or stopped the share. */
  function sync() {
    if (share && !saved) return
    const remembered = read()
    if (!remembered) {
      if (share) drop({ status: 'off' })
    } else if (share?.key === remembered.key) share = remembered
    else takeUp(remembered)
  }

  const expired = ({ changedAt }: Remembered) => Date.now() - changedAt >= LIMITS.shareLifeMs

  async function request(method: 'PUT' | 'DELETE', id: string, key: string, snapshot?: Snapshot) {
    const abort = new AbortController()
    const timeout = setTimeout(() => abort.abort(), TIMEOUT_MS)
    try {
      const response = await fetch(`/api/shares/${id}`, {
        method,
        headers: { Authorization: `Bearer ${key}` },
        body: snapshot && JSON.stringify(snapshot),
        signal: abort.signal,
      })
      const body = response.ok ? null : await response.json().catch(() => null)
      return { status: response.status, error: body?.error as unknown }
    } catch {
      return { status: 0, error: undefined }
    } finally {
      clearTimeout(timeout)
    }
  }

  async function deliver({ id, key, shown }: Remembered, method: 'PUT' | 'DELETE') {
    sending = true
    due = false
    const { status, error } = await request(method, id, key, method === 'PUT' ? shown : undefined)
    sending = false
    if (closed) return
    sync()
    // Stopped in another tab while the update was under way: it may have made the share anew.
    if (share?.key !== key) {
      if (method === 'PUT') void request('DELETE', id, key)
      return pump()
    }
    // Stopped here meanwhile: that comes next, whatever became of the update.
    if (share.stopping && method === 'PUT') return pump()

    if (status >= 200 && status < 300) {
      failures = 0
      if (method === 'DELETE') return drop({ status: 'off' })
      publish({ status: 'live', id })
      return pump()
    }
    // The key opens nothing.
    if (status === 401) return drop({ status: 'off' })
    const reason = status === 429 ? 'rate' : error === 'full' ? 'full' : null
    if (reason && state.status === 'starting') return drop({ status: 'refused', reason })

    due = true
    if (method === 'DELETE') publish({ status: 'stopping' })
    else if (state.status !== 'starting') publish({ status: 'reconnecting', id })
    retry = setTimeout(
      () => {
        retry = undefined
        pump()
      },
      Math.min(1000 * 2 ** failures++, LONGEST_WAIT_MS),
    )
  }

  /** Sends what waits, when nothing else is under way. */
  function pump() {
    if (closed) return
    sync()
    if (!share || sending || retry !== undefined) return
    if (expired(share)) {
      // It ends by itself. The server is told too: a restart may have given it longer there.
      const { id, key } = share
      drop({ status: 'off' })
      void request('DELETE', id, key)
    } else if (share.stopping) void deliver(share, 'DELETE')
    else if (due) void deliver(share, 'PUT')
  }

  /** Without waiting for the next try. */
  function sendNow() {
    due = true
    stopWaiting()
    pump()
  }

  const onVisibility = () => {
    beat()
    if (document.visibilityState === 'visible') sendNow()
  }
  const onOffline = () => {
    if (state.status === 'live') publish({ status: 'reconnecting', id: state.id })
  }
  const onStorage = (event: Event) => {
    const { key } = event as StorageEvent
    if (key === SHARE_KEY || key === null) pump()
  }
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('online', sendNow)
  window.addEventListener('offline', onOffline)
  window.addEventListener('storage', onStorage)
  sync()

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    async start(snapshot) {
      sync()
      if (closed || share || state.status === 'starting') return
      const mine = ++turn
      latest = snapshot
      publish({ status: 'starting' })
      const key = newKey()
      const id = await shareIdOf(key)
      if (mine !== turn || closed || share) return
      share = { key, id, shown: latest, changedAt: Date.now(), stopping: false }
      save()
      due = true
      beat()
      pump()
    },
    update(snapshot) {
      if (closed) return
      latest = snapshot
      sync()
      if (!share || share.stopping) return
      // A change that comes too late does not bring an expired share back.
      if (!expired(share) && !sameSnapshot(share.shown, snapshot)) {
        share.shown = snapshot
        share.changedAt = Date.now()
        save()
        due = true
      }
      pump()
    },
    stop() {
      turn++
      sync()
      if (!share) return publish({ status: 'off' })
      share.stopping = true
      save()
      stopWaiting()
      publish({ status: 'stopping' })
      pump()
    },
    close() {
      closed = true
      stopWaiting()
      clearInterval(heartbeat)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('online', sendNow)
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('storage', onStorage)
      listeners.clear()
    },
  }
}
