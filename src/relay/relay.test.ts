import { createHash } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Snapshot } from '@/match/model'
import type { SnapshotRead } from './body'
import { idOf } from './id'
import { LIMITS } from './limits'
import { createRelay, type Relay, theRelay } from './relay'

const HOUR = 3_600_000

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

/** The operator of the `n`th share: a key, and the identifier that it produces. */
function operator(n: number) {
  const key = n.toString(16).padStart(64, '0')
  const id = idOf(createHash('sha256').update(Buffer.from(key, 'hex')).digest())
  return { id, key: `Bearer ${key}` }
}

/** `name` is the first player's, by which a test knows the snapshot again. */
function snapshot(name = 'Friday final', players = 2, total = 0): Snapshot {
  return {
    version: 1,
    status: 'live',
    standings: Array.from({ length: players }, (_, index) => ({
      id: `player-${index}`.padEnd(64, 'x'),
      name: index === 0 ? name : `Player ${index}`.padEnd(24, '.'),
      total,
      rank: index + 1,
    })),
  }
}

const body = (value: Snapshot = snapshot()) =>
  vi.fn(async (): Promise<SnapshotRead> => ({ ok: true, snapshot: value }))

const put = (relay: Relay, n: number, value?: Snapshot, visitor = `visitor-${n}`) =>
  relay.put(operator(n).id, operator(n).key, visitor, body(value))

const remove = (relay: Relay, n: number) => relay.remove(operator(n).id, operator(n).key)

type Told = { event: string; data: string }

/** A viewer of the `n`th share, who reads only when the test asks. */
function watch(relay: Relay, n: number, visitor = 'viewer') {
  const connection = new AbortController()
  const watched = relay.watch(operator(n).id, visitor, connection.signal)
  if (!watched.ok) throw new Error(watched.error)
  const reader = watched.stream.getReader()
  const chunk = async () => {
    const { done, value } = await reader.read()
    return done ? null : new TextDecoder().decode(value)
  }
  /** The next event, comments left out; null when the server has closed the stream. */
  const next = async (): Promise<Told | null> => {
    for (;;) {
      const text = await chunk()
      if (text === null) return null
      const told = /^event: (.+)\ndata:(.*)\n\n$/.exec(text)
      if (told) return { event: told[1], data: told[2].trim() }
    }
  }
  /** Whether nothing waits to be read. */
  const quiet = async () => {
    let settled = false
    const pending = reader.read().then(() => (settled = true))
    await vi.advanceTimersByTimeAsync(0)
    if (settled) await pending
    return !settled
  }
  return { reader, chunk, next, quiet, abort: () => connection.abort() }
}

/** The first name of the share's next snapshot, or the event that came instead. */
const heard = async (viewer: ReturnType<typeof watch>) => {
  const told = await viewer.next()
  if (told?.event !== 'snapshot') return told?.event ?? null
  return (JSON.parse(told.data) as Snapshot).standings[0].name
}

const refusedWith = (error: string) => ({ ok: false, error })
const created = { ok: true, created: true }
const updated = { ok: true, created: false }

describe('who may write', () => {
  it('creates the share of a key that produces the identifier, then updates it', async () => {
    const relay = createRelay()

    await expect(put(relay, 1)).resolves.toEqual(created)
    await expect(put(relay, 1)).resolves.toEqual(updated)
  })

  it.each([
    ['no key', null],
    ['another scheme', 'Basic abc'],
    ['a key too short', `Bearer ${'0'.repeat(63)}`],
    ['a key that is not hex', `Bearer ${'g'.repeat(64)}`],
    ['the key of another share', operator(2).key],
  ])('refuses %s before it reads the body', async (_, key) => {
    const relay = createRelay()
    const read = body()

    await expect(relay.put(operator(1).id, key, 'a', read)).resolves.toEqual(refusedWith('key'))
    await put(relay, 1)
    await expect(relay.put(operator(1).id, key, 'a', read)).resolves.toEqual(refusedWith('key'))
    expect(relay.remove(operator(1).id, key)).toEqual(refusedWith('key'))

    expect(read).not.toHaveBeenCalled()
    await expect(heard(watch(relay, 1))).resolves.toBe('Friday final')
  })

  it('creates nothing from a body it refuses', async () => {
    const relay = createRelay()
    for (const error of ['invalid', 'size'] as const) {
      const read = async (): Promise<SnapshotRead> => ({ ok: false, error })

      await expect(relay.put(operator(1).id, operator(1).key, 'a', read)).resolves.toEqual(
        refusedWith(error),
      )
    }

    await expect(heard(watch(relay, 1))).resolves.toBe('unknown')
  })
})

describe('watching', () => {
  it('gets the current snapshot at once, then every new one', async () => {
    const relay = createRelay()
    await put(relay, 1, snapshot('one'))
    const viewer = watch(relay, 1)

    await expect(heard(viewer)).resolves.toBe('one')
    await put(relay, 1, snapshot('two'))
    await put(relay, 1, snapshot('three'))

    await expect(heard(viewer)).resolves.toBe('two')
    await expect(heard(viewer)).resolves.toBe('three')
  })

  it('sends the snapshot whole, as one line of JSON', async () => {
    const relay = createRelay()
    await put(relay, 1, snapshot('one\ntwo'))

    const told = await watch(relay, 1).next()

    expect(JSON.parse(told!.data)).toEqual(snapshot('one\ntwo'))
  })

  it('does not repeat a snapshot that shows the same', async () => {
    const relay = createRelay()
    await put(relay, 1)
    const viewer = watch(relay, 1)
    await viewer.next()

    await put(relay, 1)
    await put(relay, 1, snapshot())

    await expect(viewer.quiet()).resolves.toBe(true)
  })

  it('says that a link is not live, and closes', async () => {
    const relay = createRelay()
    const viewer = watch(relay, 1)

    await expect(viewer.chunk()).resolves.toBe('event: unknown\ndata:\n\n')
    await expect(viewer.next()).resolves.toBeNull()
    expect(relay.watch('not an identifier', 'a', new AbortController().signal).ok).toBe(true)
  })

  it('writes a comment every 25 seconds', async () => {
    const relay = createRelay()
    await put(relay, 1)
    const viewer = watch(relay, 1)
    await viewer.chunk()
    let written = false
    const comment = viewer.chunk().finally(() => (written = true))

    await vi.advanceTimersByTimeAsync(24_999)
    expect(written).toBe(false)
    await vi.advanceTimersByTimeAsync(1)

    await expect(comment).resolves.toBe(':\n\n')
    await vi.advanceTimersByTimeAsync(25_000)
    await expect(viewer.chunk()).resolves.toBe(':\n\n')
  })
})

describe('stopping', () => {
  it('tells every viewer that it ended, closes their streams, and forgets the share', async () => {
    const relay = createRelay()
    await put(relay, 1)
    const viewers = [watch(relay, 1), watch(relay, 1)]
    for (const viewer of viewers) await viewer.next()

    expect(remove(relay, 1)).toEqual({ ok: true })

    for (const viewer of viewers) {
      await expect(viewer.chunk()).resolves.toBe('event: ended\ndata:\n\n')
      await expect(viewer.next()).resolves.toBeNull()
    }
    await expect(heard(watch(relay, 1))).resolves.toBe('unknown')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('answers the same when the share is already gone', () => {
    expect(remove(createRelay(), 1)).toEqual({ ok: true })
  })

  it('does not bring back a share that was stopped while an update arrived', async () => {
    const relay = createRelay()
    await put(relay, 1)
    let arrive!: (read: SnapshotRead) => void
    const late = relay.put(
      operator(1).id,
      operator(1).key,
      'visitor-1',
      () => new Promise<SnapshotRead>((resolve) => (arrive = resolve)),
    )

    remove(relay, 1)
    arrive({ ok: true, snapshot: snapshot() })

    await expect(late).resolves.toEqual(updated)
    await expect(heard(watch(relay, 1))).resolves.toBe('unknown')
  })
})

describe('the life of a share', () => {
  it('ends after 6 hours without a change, and tells the viewers', async () => {
    const relay = createRelay()
    await put(relay, 1)
    const viewer = watch(relay, 1)
    await viewer.next()

    await vi.advanceTimersByTimeAsync(6 * HOUR - 1)
    await expect(put(relay, 1)).resolves.toEqual(updated)
    await vi.advanceTimersByTimeAsync(1)

    await expect(heard(viewer)).resolves.toBe('ended')
    await expect(heard(watch(relay, 1))).resolves.toBe('unknown')
  })

  it('starts anew with a change, and not with a repeated snapshot', async () => {
    const relay = createRelay()
    await put(relay, 1, snapshot('one'))
    await vi.advanceTimersByTimeAsync(5 * HOUR)
    await put(relay, 1, snapshot('two'))
    await vi.advanceTimersByTimeAsync(5 * HOUR)
    await put(relay, 1, snapshot('two'))

    await vi.advanceTimersByTimeAsync(HOUR - 1)
    await expect(heard(watch(relay, 1))).resolves.toBe('two')
    await vi.advanceTimersByTimeAsync(1)

    await expect(heard(watch(relay, 1))).resolves.toBe('unknown')
  })

  it('comes back under the same link from the next PUT after a restart', async () => {
    await put(createRelay(), 1)
    const restarted = createRelay()

    await expect(heard(watch(restarted, 1))).resolves.toBe('unknown')
    await expect(put(restarted, 1)).resolves.toEqual(created)
    await expect(heard(watch(restarted, 1))).resolves.toBe('Friday final')
  })
})

describe('the limit of new shares per visitor', () => {
  it('is 10 per hour, checked before the body is read', async () => {
    const relay = createRelay()
    for (let n = 1; n <= 10; n++) await expect(put(relay, n, undefined, 'a')).resolves.toEqual(created)
    const read = body()
    const eleventh = () => relay.put(operator(11).id, operator(11).key, 'a', read)

    await expect(eleventh()).resolves.toEqual(refusedWith('rate'))
    expect(read).not.toHaveBeenCalled()
    await expect(put(relay, 12, undefined, 'b')).resolves.toEqual(created)

    await vi.advanceTimersByTimeAsync(HOUR - 1)
    await expect(eleventh()).resolves.toEqual(refusedWith('rate'))
    await vi.advanceTimersByTimeAsync(1)
    await expect(eleventh()).resolves.toEqual(created)
  })
})

describe('the limit of updates per share', () => {
  it('is 60 per minute, checked before the body is read', async () => {
    const relay = createRelay()
    await put(relay, 1)
    for (let i = 0; i < 60; i++) await expect(put(relay, 1)).resolves.toEqual(updated)
    const read = body()
    const more = () => relay.put(operator(1).id, operator(1).key, 'a', read)

    await expect(more()).resolves.toEqual(refusedWith('rate'))
    expect(remove(relay, 1)).toEqual(refusedWith('rate'))
    expect(read).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(59_999)
    await expect(more()).resolves.toEqual(refusedWith('rate'))
    await vi.advanceTimersByTimeAsync(1)
    await expect(more()).resolves.toEqual(updated)
  })

  it('cannot be used up by somebody who only knows the link', async () => {
    const relay = createRelay()
    await put(relay, 1)

    for (let i = 0; i < 100; i++) await relay.put(operator(1).id, operator(2).key, 'a', body())

    await expect(put(relay, 1)).resolves.toEqual(updated)
  })
})

describe('the limit of active shares', () => {
  it('is 500, and the shares there go on', async () => {
    const relay = createRelay()
    for (let n = 1; n <= 500; n++) await put(relay, n)
    const read = body()

    await expect(relay.put(operator(501).id, operator(501).key, 'a', read)).resolves.toEqual(
      refusedWith('full'),
    )
    expect(read).not.toHaveBeenCalled()
    await expect(put(relay, 1, snapshot('two'))).resolves.toEqual(updated)

    remove(relay, 2)
    await expect(put(relay, 501)).resolves.toEqual(created)
  })

  it('holds for two shares that are admitted at once', async () => {
    const relay = createRelay()
    for (let n = 1; n <= 499; n++) await put(relay, n)

    const both = await Promise.all([put(relay, 500), put(relay, 501)])

    expect(both).toEqual([created, refusedWith('full')])
  })
})

describe('the limits of viewers', () => {
  it('lets 30 watch a share and tells the next that it is full', async () => {
    const relay = createRelay()
    await put(relay, 1)
    const viewers = Array.from({ length: 30 }, () => watch(relay, 1))
    for (const viewer of viewers) await expect(heard(viewer)).resolves.toBe('Friday final')

    const late = watch(relay, 1)
    await expect(late.chunk()).resolves.toBe('event: full\ndata:\n\n')
    await expect(late.next()).resolves.toBeNull()

    viewers[0].abort()
    await expect(heard(watch(relay, 1))).resolves.toBe('Friday final')
  })

  it('lets a visitor open 60 streams a minute', async () => {
    const relay = createRelay()
    const open = () => relay.watch(operator(1).id, 'a', new AbortController().signal)
    for (let i = 0; i < 60; i++) expect(open().ok).toBe(true)

    expect(open()).toEqual(refusedWith('rate'))
    expect(relay.watch(operator(1).id, 'b', new AbortController().signal).ok).toBe(true)
    vi.advanceTimersByTime(59_999)
    expect(open()).toEqual(refusedWith('rate'))
    vi.advanceTimersByTime(1)
    expect(open().ok).toBe(true)
  })

  it('tells the 61st stream a visitor holds open at once that it is full', async () => {
    const relay = createRelay()
    await put(relay, 1)
    await put(relay, 2)
    await put(relay, 3)
    const held = Array.from({ length: 60 }, (_, i) => watch(relay, i < 30 ? 1 : 2, 'a'))
    await vi.advanceTimersByTimeAsync(60_000)

    const late = watch(relay, 3, 'a')

    await expect(late.chunk()).resolves.toBe('event: full\ndata:\n\n')
    await expect(late.next()).resolves.toBeNull()
    await expect(heard(watch(relay, 3, 'b'))).resolves.toBe('Friday final')
    held[0].abort()
    await expect(heard(watch(relay, 3, 'a'))).resolves.toBe('Friday final')
    await held[1].reader.cancel()
    await expect(heard(watch(relay, 3, 'a'))).resolves.toBe('Friday final')
  })

  it('tells the stream after the 2,000th that it is full', async () => {
    const relay = createRelay()
    for (let n = 1; n <= 68; n++) await put(relay, n)
    const held = Array.from({ length: LIMITS.streams }, (_, i) =>
      watch(relay, Math.floor(i / 30) + 1, `viewer-${Math.floor(i / 50)}`),
    )

    expect(held).toHaveLength(2000)
    const late = watch(relay, 68, 'last')
    await expect(late.chunk()).resolves.toBe('event: full\ndata:\n\n')
    await expect(late.next()).resolves.toBeNull()
    held[0].abort()
    await expect(heard(watch(relay, 68, 'last'))).resolves.toBe('Friday final')
  })

  it('counts no stream for a connection that is gone before it opens', async () => {
    const relay = createRelay()
    await put(relay, 1)
    for (let i = 0; i < 30; i++) relay.watch(operator(1).id, 'a', AbortSignal.abort())

    await expect(heard(watch(relay, 1))).resolves.toBe('Friday final')
  })
})

describe('a viewer that does not read', () => {
  /** With names that JSON writes longest, so that 64 KB fill within the updates of one minute. */
  const large = (n: number) => {
    const made = snapshot(String(n).padStart(3, '0'), 8)
    for (const row of made.standings.slice(1)) row.name = '\ud800'.repeat(24)
    return made
  }
  const bytes = (n: number) =>
    new TextEncoder().encode(`event: snapshot\ndata: ${JSON.stringify(large(n))}\n\n`).byteLength

  it('is dropped when 64 KB wait, and frees its place', async () => {
    const relay = createRelay()
    await put(relay, 1, large(0))
    const idle = watch(relay, 1)
    const others = Array.from({ length: 29 }, () => watch(relay, 1))
    let waiting = bytes(0)
    let sent = 0
    const sendNext = async () => {
      for (const viewer of others) await viewer.next()
      await put(relay, 1, large(++sent))
      waiting += bytes(sent)
    }

    while (waiting + bytes(sent + 1) < 64 * 1024) await sendNext()
    await expect(heard(watch(relay, 1))).resolves.toBe('full')
    await sendNext()

    await expect(idle.reader.read()).rejects.toMatchObject({ name: 'AbortError' })
    await expect(heard(watch(relay, 1))).resolves.toBe(large(sent).standings[0].name)
    await expect(heard(others[0])).resolves.toBe(large(sent).standings[0].name)
  })

  it('leaves no timer behind', async () => {
    const relay = createRelay()
    await put(relay, 1)
    const viewers = [watch(relay, 1), watch(relay, 1)]
    viewers[0].abort()
    await viewers[1].reader.cancel()

    // The share's own expiry.
    expect(vi.getTimerCount()).toBe(1)
  })
})

describe('a server that is stopping', () => {
  it('cuts every stream, open or asked for later, and calls no share ended', async () => {
    const relay = createRelay()
    await put(relay, 1)
    const viewer = watch(relay, 1)
    await viewer.next()

    relay.shutDown()

    const cut = { name: 'AbortError' }
    await expect(viewer.reader.read()).rejects.toMatchObject(cut)
    await expect(watch(relay, 1).reader.read()).rejects.toMatchObject(cut)
    // Not `unknown`: a new viewer would take that for a link that is not live.
    await expect(watch(relay, 2).reader.read()).rejects.toMatchObject(cut)
  })
})

describe('the log', () => {
  it('counts a viewer who is told that it is full', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const relay = createRelay()
    await put(relay, 1)
    await put(relay, 2)
    for (let i = 0; i < 60; i++) watch(relay, i < 30 ? 1 : 2, 'a')
    await vi.advanceTimersByTimeAsync(60_000)
    watch(relay, 1, 'a')

    await vi.advanceTimersByTimeAsync(60_000)

    expect(log.mock.calls).toEqual([
      ['relay: refused in the last minute: streamsPerVisitor 1'],
    ])
  })

  it('counts the refusals once a minute, and names nobody', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const relay = createRelay()
    for (let n = 1; n <= 12; n++) await put(relay, n, snapshot('Secret'), '203.0.113.7')
    await relay.put(operator(1).id, operator(1).key, 'a', async () => ({ ok: false, error: 'size' }))
    expect(log).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(60_000)

    expect(log.mock.calls).toEqual([
      ['relay: refused in the last minute: newShares 2, snapshotBytes 1'],
    ])
    await vi.advanceTimersByTimeAsync(600_000)
    expect(log).toHaveBeenCalledTimes(1)
  })
})

describe('the one relay of the server', () => {
  it('is kept on globalThis, so that every route sees the same shares', () => {
    expect(theRelay()).toBe(theRelay())
    expect((globalThis as Record<symbol, unknown>)[Symbol.for('salip.relay')]).toBe(theRelay())
  })
})
