// The shares of this process, in memory: who may write, who watches, and when a share ends
// (docs/ARCHITECTURE.md, Data Flow; docs/SECURITY.md). Nothing here is stored or logged but counts.
import { createHash, timingSafeEqual } from 'node:crypto'
import type { Snapshot } from '@/match/model'
import type { SnapshotRead } from './body'
import { idOf } from './id'
import { KEEP_ALIVE_MS, LIMITS } from './limits'
import { rateLimiter } from './rate'

/** The codes of docs/ARCHITECTURE.md (API Contracts). */
export type RelayError = 'invalid' | 'key' | 'size' | 'rate' | 'full'

type Refused<Code extends RelayError> = { ok: false; error: Code }
const refused = <Code extends RelayError>(error: Code): Refused<Code> => ({ ok: false, error })

export type Relay = {
  /** Every check that needs no body comes before `read` is called. */
  put(
    id: string,
    authorization: string | null,
    visitor: string,
    read: () => Promise<SnapshotRead>,
  ): Promise<{ ok: true; created: boolean } | Refused<RelayError>>
  remove(id: string, authorization: string | null): { ok: true } | Refused<'key' | 'rate'>
  /** `connection` aborts when the viewer is gone. A limit on open streams is told in the stream. */
  watch(
    id: string,
    visitor: string,
    connection: AbortSignal,
  ): { ok: true; stream: ReadableStream<Uint8Array> } | Refused<'rate'>
  /** The server stops: every stream is cut, and so is each one asked for from now on. */
  shutDown(): void
}

type Viewer = { send(chunk: Uint8Array): void; end(): void; cut(): void }

type Share = {
  keyHash: Buffer
  snapshot: Snapshot
  /** What the Scoreboard shows of the snapshot. */
  content: string
  viewers: Set<Viewer>
  expiry: ReturnType<typeof setTimeout>
}

const encoder = new TextEncoder()
/** An event without data still needs its `data:` line, or the browser does not dispatch it. */
const event = (name: string, data = '') =>
  encoder.encode(`event: ${name}\ndata:${data && ` ${data}`}\n\n`)
const COMMENT = encoder.encode(':\n\n')

const snapshotEvent = (snapshot: Snapshot) => event('snapshot', JSON.stringify(snapshot))

/** A stream that says one thing and closes. */
const only = (name: 'unknown' | 'full') =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(event(name))
      controller.close()
    },
  })

/**
 * Cuts a stream for a server that stops: nothing says that the share is over, so the browser comes
 * back. The socket closes with it, where a stream that merely ends leaves it open for a next request,
 * and the process waits for that. An `AbortError` ends the response without an entry in the log.
 */
const cutStream = (controller: ReadableStreamDefaultController) =>
  controller.error(new DOMException('The server stops', 'AbortError'))

/** `change` is left out: it says how a total got where it is, not what is shown. */
const contentOf = ({ standings, ...snapshot }: Snapshot) =>
  JSON.stringify([snapshot, standings.map(({ id, name, total, rank }) => [id, name, total, rank])])

/** The hash of the operator key in `Authorization: Bearer <64 hex digits>`. */
function keyHashOf(authorization: string | null): Buffer | null {
  const key = /^Bearer ([0-9a-f]{64})$/.exec(authorization ?? '')?.[1]
  return key ? createHash('sha256').update(Buffer.from(key, 'hex')).digest() : null
}

export function createRelay(): Relay {
  const shares = new Map<string, Share>()
  const newShares = rateLimiter(LIMITS.newShares, LIMITS.rateKeys)
  const updates = rateLimiter(LIMITS.updates, LIMITS.rateKeys)
  const streamsOpened = rateLimiter(LIMITS.streamsOpened, LIMITS.rateKeys)
  /** The open connections of each visitor who has one, and of all of them. */
  const openBy = new Map<string, number>()
  let open = 0
  let stopping = false

  const refusals = new Map<keyof typeof LIMITS, number>()
  let report: ReturnType<typeof setTimeout> | undefined

  /** Once a minute, when something was refused, the log says how often per limit. */
  function count(limit: keyof typeof LIMITS) {
    refusals.set(limit, (refusals.get(limit) ?? 0) + 1)
    report ??= setTimeout(() => {
      report = undefined
      const counts = [...refusals].map(([name, times]) => `${name} ${times}`).join(', ')
      console.log(`relay: refused in the last minute: ${counts}`)
      refusals.clear()
    }, 60_000)
  }

  function refuse<Code extends RelayError>(limit: keyof typeof LIMITS, error: Code) {
    count(limit)
    return refused(error)
  }

  const expireLater = (id: string) => setTimeout(() => end(id), LIMITS.shareLifeMs)

  function end(id: string) {
    const share = shares.get(id)
    if (!share) return
    shares.delete(id)
    clearTimeout(share.expiry)
    share.viewers.forEach((viewer) => viewer.end())
  }

  function update(id: string, share: Share, snapshot: Snapshot) {
    const content = contentOf(snapshot)
    // A repeated snapshot neither reaches the viewers nor extends the life of the share.
    if (content === share.content) return
    share.snapshot = snapshot
    share.content = content
    clearTimeout(share.expiry)
    share.expiry = expireLater(id)
    const chunk = snapshotEvent(snapshot)
    share.viewers.forEach((viewer) => viewer.send(chunk))
  }

  /** The stream of one more viewer of `share`. */
  function join(share: Share, visitor: string, connection: AbortSignal) {
    openBy.set(visitor, (openBy.get(visitor) ?? 0) + 1)
    open++
    let viewer: Viewer
    let keepAlive: ReturnType<typeof setInterval>
    let connected = true

    /** Nothing more is sent. */
    const leave = () => {
      share.viewers.delete(viewer)
      clearInterval(keepAlive)
    }
    /** The connection is over, and no longer counts. */
    const release = () => {
      if (!connected) return
      connected = false
      leave()
      connection.removeEventListener('abort', release)
      open--
      const left = openBy.get(visitor)! - 1
      if (left) openBy.set(visitor, left)
      else openBy.delete(visitor)
    }

    return new ReadableStream<Uint8Array>(
      {
        start(controller) {
          viewer = {
            send(chunk) {
              controller.enqueue(chunk)
              if (controller.desiredSize! > 0) return
              // It does not read. Its place is free at once; the connection counts until it closes.
              leave()
              count('viewerBacklogBytes')
              // An `AbortError` ends the response without an entry in the log.
              controller.error(new DOMException('The viewer does not read', 'AbortError'))
            },
            end() {
              controller.enqueue(event('ended'))
              controller.close()
              release()
            },
            cut() {
              leave()
              cutStream(controller)
            },
          }
          share.viewers.add(viewer)
          keepAlive = setInterval(() => viewer.send(COMMENT), KEEP_ALIVE_MS)
          connection.addEventListener('abort', release)
          viewer.send(snapshotEvent(share.snapshot))
        },
        cancel: release,
      },
      new ByteLengthQueuingStrategy({ highWaterMark: LIMITS.viewerBacklogBytes }),
    )
  }

  return {
    async put(id, authorization, visitor, read) {
      const keyHash = keyHashOf(authorization)
      // The key first: who only knows the link must not use up what the operator may send.
      if (!keyHash || idOf(keyHash) !== id) return refused('key')
      const before = shares.get(id)
      if (before) {
        if (!timingSafeEqual(before.keyHash, keyHash)) return refused('key')
        if (!updates(id)) return refuse('updates', 'rate')
      } else {
        if (shares.size >= LIMITS.shares) return refuse('shares', 'full')
        if (!newShares(visitor)) return refuse('newShares', 'rate')
      }

      const sent = await read()
      if (!sent.ok) return sent.error === 'size' ? refuse('snapshotBytes', 'size') : sent

      // Other requests have run while the body came.
      const share = shares.get(id)
      if (share) {
        if (!timingSafeEqual(share.keyHash, keyHash)) return refused('key')
        update(id, share, sent.snapshot)
        return { ok: true, created: false }
      }
      // It was stopped or has expired meanwhile, and stays so.
      if (before) return { ok: true, created: false }
      if (shares.size >= LIMITS.shares) return refuse('shares', 'full')
      shares.set(id, {
        keyHash,
        snapshot: sent.snapshot,
        content: contentOf(sent.snapshot),
        viewers: new Set(),
        expiry: expireLater(id),
      })
      return { ok: true, created: true }
    },

    remove(id, authorization) {
      const keyHash = keyHashOf(authorization)
      if (!keyHash || idOf(keyHash) !== id) return refused('key')
      const share = shares.get(id)
      if (!share) return { ok: true }
      if (!timingSafeEqual(share.keyHash, keyHash)) return refused('key')
      if (!updates(id)) return refuse('updates', 'rate')
      end(id)
      return { ok: true }
    },

    watch(id, visitor, connection) {
      if (stopping) return { ok: true, stream: new ReadableStream({ start: cutStream }) }
      if (!streamsOpened(visitor)) return refuse('streamsOpened', 'rate')
      // A page cannot read the status of a stream, so this is said in one (PRD, FR-14).
      const full = (limit: keyof typeof LIMITS) => {
        count(limit)
        return { ok: true as const, stream: only('full') }
      }
      if ((openBy.get(visitor) ?? 0) >= LIMITS.streamsPerVisitor) return full('streamsPerVisitor')
      if (open >= LIMITS.streams) return full('streams')
      const share = shares.get(id)
      // A connection that is gone already would never be released.
      if (!share || connection.aborted) return { ok: true, stream: only('unknown') }
      if (share.viewers.size >= LIMITS.viewersPerShare) return full('viewersPerShare')
      return { ok: true, stream: join(share, visitor, connection) }
    },

    shutDown() {
      stopping = true
      shares.forEach((share) => share.viewers.forEach((viewer) => viewer.cut()))
    },
  }
}

const RELAY = Symbol.for('salip.relay')

/** The one relay of the server. On `globalThis`, because Next.js may load a module once per route. */
export function theRelay(): Relay {
  const held = globalThis as { [RELAY]?: Relay }
  if (!held[RELAY]) {
    const relay = (held[RELAY] = createRelay())
    // Next.js exits once no response is under way, and by itself a stream is under way for good.
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => relay.shutDown())
  }
  return held[RELAY]
}
