import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DELETE, PUT } from '@/app/api/shares/[id]/route'
import { createMatch, renameMatch, setScore } from '@/match/match'
import { takeSnapshot } from '@/match/standings'
import { memoryStorage } from '@/store/testing'
import { shareIdOf } from './id'
import { createShare, SHARE_KEY, type ShareEnvironment } from './operator'
import { fakePage, fakeServer } from './testing'

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const HOUR = 3_600_000
const flush = () => vi.advanceTimersByTimeAsync(0)
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)

const match = (name: string) => renameMatch(createMatch(['a', 'b']), name)
const snap = (name: string) => takeSnapshot(match(name), null)

function setup({
  storage = memoryStorage(),
  server = fakeServer(),
  page = fakePage(),
  fetch = server.fetch,
}: Partial<{
  storage: Storage
  server: ReturnType<typeof fakeServer>
  page: ReturnType<typeof fakePage>
  fetch: ShareEnvironment['fetch']
}> = {}) {
  const share = createShare({ fetch, storage, window: page.window, document: page.document })
  return { share, server, page, storage }
}

/** A share that has started and is live. */
async function live(given?: Parameters<typeof setup>[0]) {
  const made = setup(given)
  await made.share.start(snap('one'))
  await flush()
  return made
}

const remembered = (storage: Storage) => JSON.parse(storage.getItem(SHARE_KEY) ?? 'null')

describe('starting a share', () => {
  it('makes a key, sends the snapshot under the identifier it produces, and goes live', async () => {
    const { share, server, storage } = setup()
    const states: string[] = []
    share.subscribe(() => states.push(share.getState().status))
    expect(share.getState()).toEqual({ status: 'off' })

    await share.start(snap('one'))
    await flush()

    const [{ method, path, key, body }] = server.requests
    const id = await shareIdOf(key)
    expect(key).toMatch(/^[0-9a-f]{64}$/)
    expect({ method, path, body }).toEqual({
      method: 'PUT',
      path: `/api/shares/${id}`,
      body: snap('one'),
    })
    expect(share.getState()).toEqual({ status: 'live', id })
    expect(states).toEqual(['starting', 'live'])
    expect(remembered(storage).key).toBe(key)
    expect(SHARE_KEY).toBe('salip.share')
  })

  it.each([
    [429, 'rate', 'rate'],
    [503, 'full', 'full'],
  ])('says why it is refused with %i, and forgets the key', async (status, error, reason) => {
    const server = fakeServer()
    server.answer(status, error)
    const { share, storage } = setup({ server })

    await share.start(snap('one'))
    await flush()
    await wait(10 * 60_000)

    expect(share.getState()).toEqual({ status: 'refused', reason })
    expect(storage.getItem(SHARE_KEY)).toBeNull()
    expect(server.requests).toHaveLength(1)

    server.answer(201)
    await share.start(snap('one'))
    await flush()
    expect(share.getState().status).toBe('live')
    expect(server.requests[1].key).not.toBe(server.requests[0].key)
  })

  it('goes on trying when the 503 is not the application’s', async () => {
    const server = fakeServer()
    server.answer(503)
    const { share } = setup({ server })

    await share.start(snap('one'))
    await flush()
    expect(share.getState()).toEqual({ status: 'starting' })

    server.answer(201)
    await wait(1000)
    expect(share.getState().status).toBe('live')
  })

  it('starts one share however often it is asked', async () => {
    const { share, server } = setup()

    const first = share.start(snap('one'))
    await share.start(snap('one'))
    await first
    await flush()
    await share.start(snap('one'))
    await flush()

    expect(server.requests).toHaveLength(1)
  })

  it('sends nothing when it is stopped before its key is made', async () => {
    const { share, server, storage } = setup()

    const starting = share.start(snap('one'))
    share.stop()
    await starting
    await wait(HOUR)

    expect(share.getState()).toEqual({ status: 'off' })
    expect(server.requests).toEqual([])
    expect(storage.getItem(SHARE_KEY)).toBeNull()
  })

  it('sends what the Scoreboard shows by the time the key is made', async () => {
    const { share, server } = setup()

    const starting = share.start(snap('one'))
    share.update(snap('two'))
    await starting
    await flush()

    expect(server.log()).toEqual(['PUT two'])
  })
})

describe('updating a share', () => {
  it('sends one request at a time, and only the latest of those that wait', async () => {
    const server = fakeServer()
    server.hold()
    const { share } = await live({ server })

    share.update(snap('two'))
    share.update(snap('three'))
    await flush()
    expect(server.log()).toEqual(['PUT one'])
    server.release()
    await flush()

    expect(server.log()).toEqual(['PUT one', 'PUT three'])
  })

  it('sends nothing when the Scoreboard shows the same', async () => {
    const { share, server } = await live()
    const moved = snap('one')
    moved.standings[0].change = 5

    share.update(snap('one'))
    share.update(moved)
    await flush()

    expect(server.log()).toEqual(['PUT one'])
  })

  it('sends nothing while no share runs', async () => {
    const { share, server } = setup()

    share.update(snap('one'))
    await wait(HOUR)

    expect(server.requests).toEqual([])
  })

  it('repeats the snapshot every 60 seconds while the page is visible', async () => {
    const { server } = await live()

    await wait(59_999)
    expect(server.log()).toEqual(['PUT one'])
    await wait(1)
    await wait(60_000)

    expect(server.log()).toEqual(['PUT one', 'PUT one', 'PUT one'])
  })

  it('rests while the page is hidden, and sends at once when it is visible again', async () => {
    const { server, page } = await live()

    page.hide()
    await wait(5 * 60_000)
    expect(server.requests).toHaveLength(1)
    page.show()
    await flush()
    expect(server.requests).toHaveLength(2)

    await wait(60_000)
    expect(server.requests).toHaveLength(3)
  })

  it('has no heartbeat when it starts on a hidden page', async () => {
    const page = fakePage()
    page.hide()
    const { server } = await live({ page })

    await wait(5 * 60_000)

    expect(server.requests).toHaveLength(1)
  })
})

describe('a share whose updates do not arrive', () => {
  it('says that it is reconnecting, tries again ever more slowly, and catches up', async () => {
    const { share, server } = await live()
    server.goDown()

    share.update(snap('two'))
    await flush()
    expect(share.getState().status).toBe('reconnecting')
    const tries = () => server.requests.length - 2
    for (const [after, delay] of [1, 2, 4, 8, 10, 10].entries()) {
      await wait(delay * 1000 - 1)
      expect(tries()).toBe(after)
      await wait(1)
      expect(tries()).toBe(after + 1)
    }
    share.update(snap('three'))
    server.answer(204)
    await wait(10_000)

    expect(server.log().at(-1)).toBe('PUT three')
    expect(share.getState().status).toBe('live')
  })

  it('knows at once when the connection goes, and tries at once when it is back', async () => {
    const { share, server, page } = await live()

    page.goOffline()
    expect(share.getState().status).toBe('reconnecting')
    page.goOnline()
    await flush()

    expect(server.log()).toEqual(['PUT one', 'PUT one'])
    expect(share.getState().status).toBe('live')
  })

  it.each([
    [429, 'rate'],
    [503, 'full'],
    [500, undefined],
  ])('keeps its key and tries later after %i', async (status, error) => {
    const { share, server, storage } = await live()
    server.answer(status, error)

    share.update(snap('two'))
    await flush()
    expect(share.getState().status).toBe('reconnecting')
    server.answer(201)
    await wait(1000)

    expect(share.getState().status).toBe('live')
    expect(server.log()).toEqual(['PUT one', 'PUT two', 'PUT two'])
    expect(remembered(storage).key).toBe(server.requests[0].key)
  })

  it('gives up a request without an answer after 10 seconds', async () => {
    const { share, server } = await live()
    server.hold()
    share.update(snap('two'))

    await wait(9_999)
    expect(share.getState().status).toBe('live')
    await wait(1)

    expect(share.getState().status).toBe('reconnecting')
    server.release()
    await wait(1000)
    expect(share.getState().status).toBe('live')
  })

  it('forgets a key that the server refuses', async () => {
    const { share, server, storage } = await live()
    server.answer(401, 'key')

    share.update(snap('two'))
    await wait(HOUR)

    expect(share.getState()).toEqual({ status: 'off' })
    expect(storage.getItem(SHARE_KEY)).toBeNull()
    expect(server.requests).toHaveLength(2)
  })
})

describe('stopping a share', () => {
  it('deletes it, forgets the key, and sends nothing more', async () => {
    const { share, server, storage } = await live()

    share.stop()
    await flush()
    await wait(HOUR)

    expect(server.log()).toEqual(['PUT one', 'DELETE'])
    expect(server.requests[1].key).toBe(server.requests[0].key)
    expect(share.getState()).toEqual({ status: 'off' })
    expect(storage.getItem(SHARE_KEY)).toBeNull()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('deletes only after the update on its way, so that it cannot come back', async () => {
    const server = fakeServer()
    server.hold()
    const { share } = await live({ server })

    share.update(snap('two'))
    share.stop()
    await flush()
    expect(server.log()).toEqual(['PUT one'])
    server.release()
    await flush()

    expect(server.log()).toEqual(['PUT one', 'DELETE'])
    expect(share.getState()).toEqual({ status: 'off' })
  })

  it('goes on trying while the server cannot be reached, and sends no update', async () => {
    const { share, server, storage } = await live()
    server.goDown()

    share.stop()
    expect(share.getState()).toEqual({ status: 'stopping' })
    await flush()
    share.update(snap('two'))
    await wait(1000)
    expect(share.getState()).toEqual({ status: 'stopping' })
    expect(storage.getItem(SHARE_KEY)).not.toBeNull()
    server.answer(204)
    await wait(2000)

    expect(server.log()).toEqual(['PUT one', 'DELETE', 'DELETE', 'DELETE'])
    expect(share.getState()).toEqual({ status: 'off' })
  })

  it('says at once that it is stopping, also while an update is on its way', async () => {
    const { share, server } = await live()
    server.hold()
    share.update(snap('two'))

    share.stop()

    expect(share.getState()).toEqual({ status: 'stopping' })
    server.release()
    await flush()
    expect(share.getState()).toEqual({ status: 'off' })
  })

  it('can be given up while it starts with no server to reach', async () => {
    const server = fakeServer()
    server.goDown()
    const { share } = setup({ server })
    await share.start(snap('one'))
    await flush()

    share.stop()
    await flush()

    expect(share.getState()).toEqual({ status: 'stopping' })
    server.answer(204)
    await wait(10_000)
    expect(share.getState()).toEqual({ status: 'off' })
  })

  it('is finished by a reload that happened before the server heard of it', async () => {
    const { share, server, storage } = await live()
    server.goDown()
    share.stop()
    await flush()
    share.close()

    const next = fakeServer()
    const again = setup({ storage, server: next })
    expect(again.share.getState()).toEqual({ status: 'stopping' })
    again.share.update(snap('two'))
    await flush()

    expect(next.log()).toEqual(['DELETE'])
    expect(again.share.getState()).toEqual({ status: 'off' })
    expect(storage.getItem(SHARE_KEY)).toBeNull()
  })

  it('clears a refusal', async () => {
    const server = fakeServer()
    server.answer(429, 'rate')
    const { share } = await live({ server })

    share.stop()

    expect(share.getState()).toEqual({ status: 'off' })
    expect(server.requests).toHaveLength(1)
  })
})

describe('a reload', () => {
  it('goes on with the same share at once', async () => {
    const first = await live()
    const id = await shareIdOf(first.server.requests[0].key)
    first.share.close()

    const { share, server } = setup({ storage: first.storage })
    expect(share.getState()).toEqual({ status: 'reconnecting', id })
    await flush()

    expect(server.requests).toEqual([first.server.requests[0]])
    expect(share.getState()).toEqual({ status: 'live', id })
    await wait(60_000)
    expect(server.requests).toHaveLength(2)
  })

  it.each([
    ['text', 'x'],
    ['nothing in it', '{}'],
    ['a key that is none', JSON.stringify({ key: 'short' })],
  ])('starts off when what was remembered is %s', async (_, value) => {
    const storage = memoryStorage({ 'salip.share': value })

    const { share, server } = setup({ storage })
    await wait(HOUR)

    expect(share.getState()).toEqual({ status: 'off' })
    expect(server.requests).toEqual([])
    expect(storage.getItem(SHARE_KEY)).toBeNull()
  })

  it('works on when the browser saves nothing', async () => {
    const storage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('blocked')
      },
      removeItem: () => {},
    } as unknown as Storage
    const { share, server } = await live({ storage })

    share.update(snap('two'))
    await flush()
    expect(share.getState().status).toBe('live')
    share.stop()
    await flush()

    expect(server.log()).toEqual(['PUT one', 'PUT two', 'DELETE'])
  })
})

describe('6 hours without a change', () => {
  it('end the share, however often the snapshot was repeated', async () => {
    const { share, server, storage } = await live()

    await wait(6 * HOUR - 60_000)
    expect(share.getState().status).toBe('live')
    await wait(60_000)

    expect(server.log().at(-1)).toBe('DELETE')
    expect(share.getState()).toEqual({ status: 'off' })
    expect(storage.getItem(SHARE_KEY)).toBeNull()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('start anew with every change', async () => {
    const { share } = await live()

    await wait(5 * HOUR)
    share.update(takeSnapshot(setScore(match('one'), 'a', 1, 5), null))
    await wait(5 * HOUR)

    expect(share.getState().status).toBe('live')
    await wait(HOUR)
    expect(share.getState().status).toBe('off')
  })

  it('end it also while the page is closed, so that the link does not come back', async () => {
    const first = await live()
    first.share.close()
    await wait(6 * HOUR)

    const { share, server } = setup({ storage: first.storage })
    share.update(snap('two'))
    await flush()

    expect(server.log()).toEqual(['DELETE'])
    expect(share.getState()).toEqual({ status: 'off' })
  })

  it('are not undone by a change that comes after them', async () => {
    const { share, server, page } = await live()
    page.hide()
    await wait(7 * HOUR)

    share.update(snap('two'))
    await flush()

    expect(server.log()).toEqual(['PUT one', 'DELETE'])
    expect(share.getState()).toEqual({ status: 'off' })
  })
})

describe('a second tab', () => {
  async function two() {
    const first = await live()
    const second = setup({ storage: first.storage })
    await flush()
    return { first, second }
  }

  it('takes over a stop at once, and cannot bring the share back', async () => {
    const { first, second } = await two()

    first.share.stop()
    await flush()
    second.page.storageChanged(SHARE_KEY)
    expect(second.share.getState()).toEqual({ status: 'off' })
    second.share.update(snap('two'))
    await wait(HOUR)

    expect(second.server.log()).toEqual(['PUT one'])
  })

  it('finds out before it sends, also without being told', async () => {
    const { first, second } = await two()

    first.share.stop()
    await flush()
    await wait(60_000)

    expect(second.server.log()).toEqual(['PUT one'])
    expect(second.share.getState()).toEqual({ status: 'off' })
  })

  it('undoes an update that was on its way while the other tab stopped', async () => {
    const { first, second } = await two()
    second.server.hold()
    second.share.update(snap('two'))

    first.share.stop()
    await flush()
    second.server.release()
    await flush()

    // The update may have reached the server after the stop, and made the share anew.
    expect(second.server.log()).toEqual(['PUT one', 'PUT two', 'DELETE'])
    expect(second.server.requests[2].key).toBe(first.server.requests[0].key)
    expect(second.share.getState()).toEqual({ status: 'off' })
  })

  it('takes up a share that was started in the other one', async () => {
    const early = setup()
    const first = await live({ storage: early.storage })

    early.page.storageChanged(SHARE_KEY)
    await flush()

    expect(early.share.getState()).toEqual(first.share.getState())
    expect(early.server.requests).toEqual(first.server.requests)
  })

  it('takes it up, not a second one, when asked to start', async () => {
    const early = setup()
    const first = await live({ storage: early.storage })

    await early.share.start(snap('one'))
    await flush()

    expect(early.server.requests).toEqual(first.server.requests)
  })

  it('pays no heed to the rest of the storage', async () => {
    const { second } = await two()

    second.page.storageChanged('salip.match')
    await flush()

    expect(second.server.requests).toHaveLength(1)
    expect(second.share.getState().status).toBe('live')
  })
})

describe('closing', () => {
  it('releases every timer and listener, and leaves the share as it is', async () => {
    const { share, server, page, storage } = await live()

    share.close()
    page.goOnline()
    page.hide()
    page.show()
    share.update(snap('two'))
    await wait(HOUR)

    expect(vi.getTimerCount()).toBe(0)
    expect(server.requests).toHaveLength(1)
    expect(storage.getItem(SHARE_KEY)).not.toBeNull()
  })
})

describe('the browser’s own window', () => {
  it('is what a share uses when it is given no other', async () => {
    const server = fakeServer()
    const page = fakePage()
    const storage = memoryStorage()
    vi.stubGlobal('window', Object.assign(page.window, { localStorage: storage, fetch: server.fetch }))
    vi.stubGlobal('document', page.document)

    const share = createShare()
    await share.start(snap('one'))
    await flush()

    expect(share.getState().status).toBe('live')
    expect(remembered(storage)).not.toBeNull()
    share.close()
  })
})

describe('against the server’s own routes', () => {
  it('speaks of keys, identifiers, and snapshots as they do', async () => {
    const fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const handler = init!.method === 'PUT' ? PUT : DELETE
      const request = new Request(`http://salip.test${input}`, init)
      return handler(request, { params: Promise.resolve({ id: String(input).split('/').at(-1)! }) })
    }) as typeof globalThis.fetch
    const { share } = await live({ fetch })

    expect(share.getState().status).toBe('live')
    share.stop()
    await flush()
    expect(share.getState().status).toBe('off')
  })
})
