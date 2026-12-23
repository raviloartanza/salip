import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { createMatch, renamePlayer } from '@/match/match'
import { takeSnapshot } from '@/match/standings'
import { idOf } from '@/relay/id'
import { DELETE, GET, PUT } from './route'

// The route shares the one relay of the process, so every test has a key and a visitor of its own.
let made = 0
function operator() {
  const n = ++made
  const key = n.toString(16).padStart(64, '0')
  const id = idOf(createHash('sha256').update(Buffer.from(key, 'hex')).digest())
  return { id, key: `Bearer ${key}`, address: `203.0.113.${n}` }
}
type Operator = ReturnType<typeof operator>

/** A snapshot known again by its first player's name. */
const snapshot = (name: string) => takeSnapshot(renamePlayer(createMatch(['a', 'b']), 'a', name))

const context = (id: string) => ({ params: Promise.resolve({ id }) })

function call(
  handler: typeof PUT,
  { id, key, address }: Operator,
  init: RequestInit & { headers?: Record<string, string> } = {},
) {
  const request = new Request(`http://salip.test/api/shares/${id}`, {
    ...init,
    headers: { Authorization: key, 'CF-Connecting-IP': address, ...init.headers },
  })
  return handler(request, context(id))
}

const put = (who: Operator, body = JSON.stringify(snapshot('Friday final')), init = {}) =>
  call(PUT, who, { method: 'PUT', body, ...init })

const answerOf = async (response: Response) => [response.status, await response.text()]

async function firstEvent(response: Response) {
  const reader = response.body!.getReader()
  const { value } = await reader.read()
  await reader.cancel()
  return new TextDecoder().decode(value)
}

describe('PUT /api/shares/[id]', () => {
  it('answers 201 when it creates the share and 204 when it updates it', async () => {
    const who = operator()

    await expect(answerOf(await put(who))).resolves.toEqual([201, ''])
    await expect(answerOf(await put(who))).resolves.toEqual([204, ''])
  })

  it('answers 401 for a key that is not the share’s', async () => {
    const who = operator()

    const response = await put({ ...who, key: operator().key })

    await expect(answerOf(response)).resolves.toEqual([401, '{"error":"key"}'])
  })

  it('answers 400 for what is not a snapshot', async () => {
    const response = await put(operator(), '{"name":"Dina"}')

    await expect(answerOf(response)).resolves.toEqual([400, '{"error":"invalid"}'])
  })

  it('answers 413 for more than 8 KB', async () => {
    const response = await put(operator(), ' '.repeat(8193))

    await expect(answerOf(response)).resolves.toEqual([413, '{"error":"size"}'])
  })

  it('answers 429 to the 11th new share of an address, and lets another address on', async () => {
    const address = '198.51.100.1'
    for (let i = 0; i < 10; i++) expect((await put({ ...operator(), address })).status).toBe(201)

    const response = await put({ ...operator(), address })

    await expect(answerOf(response)).resolves.toEqual([429, '{"error":"rate"}'])
    expect((await put(operator())).status).toBe(201)
  })
})

describe('GET /api/shares/[id]', () => {
  it('opens an event stream that no cache may keep or change', async () => {
    const who = operator()
    await put(who)

    const response = await call(GET, who)

    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('text/event-stream')
    expect(response.headers.get('cache-control')).toBe('no-cache, no-transform')
    await expect(firstEvent(response)).resolves.toMatch(
      /^event: snapshot\ndata: \{.*"name":"Friday final".*\}\n\n$/,
    )
  })

  it('answers a link that is not live in the stream, never with 404', async () => {
    const response = await call(GET, { ...operator(), id: 'no-such-share' })

    expect(response.status).toBe(200)
    await expect(firstEvent(response)).resolves.toBe('event: unknown\ndata:\n\n')
  })

  it('answers 429 to the 61st stream of an address within a minute', async () => {
    const who = operator()
    for (let i = 0; i < 60; i++) await (await call(GET, who)).body!.cancel()

    await expect(answerOf(await call(GET, who))).resolves.toEqual([429, '{"error":"rate"}'])
  })
})

describe('DELETE /api/shares/[id]', () => {
  it('answers 204, also when the share is already gone', async () => {
    const who = operator()
    await put(who)

    for (let i = 0; i < 2; i++) {
      await expect(answerOf(await call(DELETE, who, { method: 'DELETE' }))).resolves.toEqual([
        204,
        '',
      ])
    }
    await expect(firstEvent(await call(GET, who))).resolves.toContain('unknown')
  })

  it('answers 401 for another key', async () => {
    const who = operator()

    const response = await call(DELETE, { ...who, key: operator().key }, { method: 'DELETE' })

    await expect(answerOf(response)).resolves.toEqual([401, '{"error":"key"}'])
  })
})
