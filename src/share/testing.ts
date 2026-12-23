// Stand-ins for the server, the window, and the event stream, for the tests.

export type Sent = {
  method: string
  path: string
  key: string
  body: { standings: { name: string }[] } | null
}

type Reply = { status: number; error?: string } | 'down'

/** A server that records what it is sent, and answers as the test says. */
export function fakeServer() {
  const requests: Sent[] = []
  let reply: Reply = { status: 204 }
  let held: (() => void)[] | null = null

  const fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const headers = new Headers(init.headers)
    requests.push({
      method: init.method!,
      path: String(input),
      key: headers.get('authorization')!.replace('Bearer ', ''),
      body: typeof init.body === 'string' ? JSON.parse(init.body) : null,
    })
    const waiting = held
    if (waiting) {
      await new Promise<void>((resolve, reject) => {
        waiting.push(resolve)
        init.signal?.addEventListener('abort', () => reject(new DOMException('', 'AbortError')))
      })
    }
    if (reply === 'down') throw new TypeError('Failed to fetch')
    const { status, error } = reply
    return new Response(error ? JSON.stringify({ error }) : null, { status })
  }) as typeof globalThis.fetch

  return {
    requests,
    fetch,
    /** The requests as "PUT <first name of the standings>" and "DELETE". */
    log: () =>
      requests.map(({ method, body }) => `${method} ${body?.standings[0].name ?? ''}`.trim()),
    answer(status: number, error?: string) {
      reply = { status, error }
    },
    goDown() {
      reply = 'down'
    },
    /** Keeps every request from here on waiting. */
    hold() {
      held = []
    },
    release() {
      held?.forEach((resolve) => resolve())
      held = null
    },
  }
}

/** A window and a document that hear only what the test tells them. */
export function fakePage() {
  const window = new EventTarget()
  const document = Object.assign(new EventTarget(), {
    visibilityState: 'visible' as DocumentVisibilityState,
  })
  const see = (state: DocumentVisibilityState) => {
    document.visibilityState = state
    document.dispatchEvent(new Event('visibilitychange'))
  }
  return {
    window,
    document,
    hide: () => see('hidden'),
    show: () => see('visible'),
    goOffline: () => window.dispatchEvent(new Event('offline')),
    goOnline: () => window.dispatchEvent(new Event('online')),
    /** Another tab has written this key. */
    storageChanged: (key: string | null) =>
      window.dispatchEvent(Object.assign(new Event('storage'), { key })),
  }
}

/** Event streams that say only what the test makes them say. */
export function fakeStreams() {
  const opened: FakeEventSource[] = []
  class FakeEventSource extends EventTarget {
    closed = false
    constructor(readonly url: string) {
      super()
      opened.push(this)
    }
    close() {
      this.closed = true
    }
  }
  const last = () => opened[opened.length - 1]
  return {
    EventSource: FakeEventSource,
    opened,
    last,
    send: (name: string, data = '') =>
      last().dispatchEvent(new MessageEvent(name, { data })),
    /** The connection breaks, or the server refuses it. */
    drop: () => last().dispatchEvent(new Event('error')),
  }
}
