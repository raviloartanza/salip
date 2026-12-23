import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMatch, renamePlayer } from '@/match/match'
import { takeSnapshot } from '@/match/standings'
import { fakePage, fakeStreams } from './testing'
import { watchShare } from './viewer'

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const ID = 'csm7nbfrca'
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)
/** A snapshot known again by its first player's name. */
const snap = (name: string) => takeSnapshot(renamePlayer(createMatch(['a', 'b']), 'a', name))

function setup(id = ID) {
  const streams = fakeStreams()
  const page = fakePage()
  const viewer = watchShare(id, {
    EventSource: streams.EventSource,
    window: page.window,
    document: page.document,
  })
  const send = (name: string) => streams.send('snapshot', JSON.stringify(snap(name)))
  const status = () => viewer.getState().status
  return { viewer, streams, page, send, status }
}

/** A viewer who has the standings. */
function live() {
  const made = setup()
  made.send('one')
  return made
}

/** Lets `ms` pass with a server that knows no such share. */
async function unknownFor(ms: number, made: ReturnType<typeof setup>, event = 'unknown') {
  for (let passed = 0; passed < ms; passed += 8000) {
    made.streams.send(event)
    await wait(8000)
  }
}

describe('watching a share', () => {
  it('connects, then shows the standings and every change of them', () => {
    const { viewer, streams, send } = setup()
    const heard = vi.fn()
    viewer.subscribe(heard)
    expect(viewer.getState()).toEqual({ status: 'connecting', snapshot: null, previous: null })
    expect(streams.opened.map((stream) => stream.url)).toEqual([`/api/shares/${ID}`])

    send('one')
    expect(viewer.getState()).toEqual({ status: 'live', snapshot: snap('one'), previous: null })
    send('two')

    expect(viewer.getState()).toEqual({
      status: 'live',
      snapshot: snap('two'),
      previous: snap('one'),
    })
    expect(heard).toHaveBeenCalledTimes(2)
  })

  it('reads the identifier as a link shows it', () => {
    const { streams } = setup('CSM7N-BFRCA')

    expect(streams.last().url).toBe(`/api/shares/${ID}`)
  })

  it.each([
    ['not JSON', '{"version":'],
    ['not a snapshot', '{"version":1}'],
    ['more than a snapshot', JSON.stringify({ ...snap('x'), html: '<b>' })],
  ])('ignores what is %s', (_, data) => {
    const { viewer, streams } = live()
    const before = viewer.getState()

    streams.send('snapshot', data)

    expect(viewer.getState()).toBe(before)
  })

  it('takes the control characters and direction marks out of the names', () => {
    const { viewer, streams } = setup()

    const sent = snap('x')
    sent.standings[0].name = 'Fri\u202Eday\u0007'
    streams.send('snapshot', JSON.stringify(sent))

    expect(viewer.getState().snapshot?.standings[0].name).toBe('Friday')
  })
})

describe('a connection that drops', () => {
  it('keeps the last standings, says that it is reconnecting, and catches up', async () => {
    const { viewer, streams, send, status } = live()

    streams.drop()
    expect(viewer.getState()).toMatchObject({ status: 'reconnecting', snapshot: snap('one') })
    expect(streams.last().closed).toBe(true)
    await wait(1000)
    expect(streams.opened).toHaveLength(2)
    send('two')

    expect(status()).toBe('live')
    expect(viewer.getState().previous).toEqual(snap('one'))
  })

  it('does not take the same standings for a change', async () => {
    const { viewer, streams, send, status } = live()
    const { snapshot, previous } = viewer.getState()

    streams.drop()
    await wait(1000)
    send('one')

    expect(status()).toBe('live')
    expect(viewer.getState().snapshot).toBe(snapshot)
    expect(viewer.getState().previous).toBe(previous)
  })

  it('tries again within 10 seconds, however long it lasts', async () => {
    const { streams, status } = setup()
    for (const delay of [1, 2, 4, 8, 8, 8]) {
      const opened = streams.opened.length
      streams.drop()
      await wait(delay * 1000 - 1)
      expect(streams.opened).toHaveLength(opened)
      await wait(1)
      expect(streams.opened).toHaveLength(opened + 1)
    }

    expect(status()).toBe('connecting')
  })

  it('notices that the connection is gone, and connects at once when it is back', () => {
    const { streams, page, status } = live()

    page.goOffline()
    expect(status()).toBe('reconnecting')
    page.goOnline()

    expect(streams.opened).toHaveLength(2)
    expect(streams.opened[0].closed).toBe(true)
  })

  it('connects anew when the page is visible again, without a word about it', () => {
    const { streams, page, send, status } = live()

    page.hide()
    page.show()

    expect(streams.opened).toHaveLength(2)
    expect(streams.opened[0].closed).toBe(true)
    expect(status()).toBe('live')
    send('two')
    expect(status()).toBe('live')
  })
})

describe('a link that is not live', () => {
  it('is said at once to somebody who never saw it', async () => {
    const { streams, status } = setup()

    streams.send('unknown')
    await wait(10 * 60_000)

    expect(status()).toBe('not-live')
    expect(streams.opened).toHaveLength(1)
    expect(streams.last().closed).toBe(true)
  })

  it('is retried for 2 minutes when it was live', async () => {
    const made = live()

    await unknownFor(120_000, made)
    expect(made.viewer.getState()).toMatchObject({
      status: 'reconnecting',
      snapshot: snap('one'),
    })
    made.streams.send('unknown')

    expect(made.status()).toBe('not-live')
    const opened = made.streams.opened.length
    await wait(60_000)
    expect(made.streams.opened).toHaveLength(opened)
  })

  it('comes back within those 2 minutes, which then start anew', async () => {
    const made = live()
    await unknownFor(112_000, made)

    made.send('two')
    expect(made.status()).toBe('live')
    made.streams.drop()
    await wait(1000)
    await unknownFor(112_000, made)

    expect(made.status()).toBe('reconnecting')
  })
})

describe('a share with its most viewers', () => {
  it('is said at once to somebody who never saw it', async () => {
    const { streams, status } = setup()

    streams.send('full')
    await wait(10 * 60_000)

    expect(status()).toBe('full')
    expect(streams.opened).toHaveLength(1)
  })

  it('is retried by somebody who had a place, whose own old connection may hold it', async () => {
    const made = live()

    await unknownFor(120_000, made, 'full')
    expect(made.status()).toBe('reconnecting')
    made.streams.send('full')

    expect(made.status()).toBe('full')
  })
})

describe('a share that ended', () => {
  it('is over for good', async () => {
    const { viewer, streams, page, status } = live()

    streams.send('ended')
    page.goOnline()
    page.show()
    page.goOffline()
    streams.drop()
    await wait(10 * 60_000)

    expect(status()).toBe('ended')
    expect(viewer.getState().snapshot).toEqual(snap('one'))
    expect(streams.opened).toHaveLength(1)
    expect(streams.last().closed).toBe(true)
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('closing', () => {
  it('releases the stream, the timers, and the listeners', async () => {
    const { viewer, streams, page } = live()
    streams.drop()

    viewer.close()
    page.goOnline()
    page.show()
    await wait(60_000)

    expect(vi.getTimerCount()).toBe(0)
    expect(streams.opened).toHaveLength(1)
  })
})

describe('the browser’s own window', () => {
  it('is what a viewer uses when it is given no other', () => {
    const streams = fakeStreams()
    const page = fakePage()
    vi.stubGlobal('window', page.window)
    vi.stubGlobal('document', page.document)
    vi.stubGlobal('EventSource', streams.EventSource)

    const viewer = watchShare(ID)

    expect(streams.opened).toHaveLength(1)
    viewer.close()
  })
})
