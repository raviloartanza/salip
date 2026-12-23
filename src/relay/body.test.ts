import { describe, expect, it, vi } from 'vitest'
import { createMatch } from '@/match/match'
import { takeSnapshot } from '@/match/standings'
import { readSnapshot } from './body'
import { LIMITS } from './limits'

const snapshot = takeSnapshot(createMatch(['a', 'b']))

const put = (body: BodyInit, headers: Record<string, string> = {}) =>
  new Request('http://salip.test/api/shares/x', {
    method: 'PUT',
    body,
    headers,
    duplex: 'half',
  } as RequestInit)

/** A body sent in pieces, without a length named beforehand. */
function pieces(...chunks: string[]) {
  const pull = vi.fn((controller: ReadableStreamDefaultController<Uint8Array>) => {
    const chunk = chunks.shift()
    if (chunk === undefined) controller.close()
    else controller.enqueue(new TextEncoder().encode(chunk))
  })
  return { pull, stream: new ReadableStream<Uint8Array>({ pull }, { highWaterMark: 0 }) }
}

/** The snapshot with spaces after it, `bytes` long in all. */
const padded = (bytes: number) => JSON.stringify(snapshot).padEnd(bytes, ' ')

describe('reading a snapshot from a request', () => {
  it('gives the snapshot that passes validation', async () => {
    await expect(readSnapshot(put(JSON.stringify(snapshot)))).resolves.toEqual({
      ok: true,
      snapshot,
    })
  })

  it('reads a body sent in pieces, a character cut in two included', async () => {
    const named = { ...snapshot, standings: [{ ...snapshot.standings[0], name: 'Déjà' }] }
    const bytes = new TextEncoder().encode(JSON.stringify(named))
    const cut = bytes.indexOf(0xc3) + 1
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(bytes.slice(0, cut))
        controller.enqueue(bytes.slice(cut))
        controller.close()
      },
    })

    await expect(readSnapshot(put(stream))).resolves.toEqual({ ok: true, snapshot: named })
  })

  it.each([
    ['nothing', ''],
    ['not JSON', '{"version":'],
    ['not a snapshot', '{"version":1}'],
    ['more than a snapshot', JSON.stringify({ ...snapshot, extra: true })],
  ])('refuses %s as invalid', async (_, body) => {
    await expect(readSnapshot(put(body))).resolves.toEqual({ ok: false, error: 'invalid' })
  })

  it('refuses a body that is not UTF-8, and one that breaks off', async () => {
    const broken = new ReadableStream({ pull: (controller) => controller.error(new Error('gone')) })

    for (const body of [new Uint8Array([0xff, 0xfe]), broken]) {
      await expect(readSnapshot(put(body))).resolves.toEqual({ ok: false, error: 'invalid' })
    }
  })

  it('takes a body of 8 KB and refuses one byte more', async () => {
    expect(LIMITS.snapshotBytes).toBe(8192)

    await expect(readSnapshot(put(padded(8192)))).resolves.toMatchObject({ ok: true })
    await expect(readSnapshot(put(padded(8193)))).resolves.toEqual({ ok: false, error: 'size' })
  })

  it('takes the largest snapshot a match can produce', async () => {
    // A lone surrogate is the character that JSON writes longest: 6 bytes.
    const name = (length: number) => '\ud800'.repeat(length)
    const largest = {
      ...snapshot,
      standings: Array.from({ length: 8 }, (_, index) => ({
        id: String(index).padStart(64, '0'),
        name: name(24),
        total: -9_999_900,
        rank: 8,
      })),
    }

    await expect(readSnapshot(put(JSON.stringify(largest)))).resolves.toMatchObject({ ok: true })
  })

  it('reads nothing of a body whose named length is too great', async () => {
    const { pull, stream } = pieces('x'.repeat(100))

    const read = await readSnapshot(put(stream, { 'Content-Length': '8193' }))

    expect(read).toEqual({ ok: false, error: 'size' })
    expect(pull).not.toHaveBeenCalled()
  })

  it('reads a body of no named length no further than the limit', async () => {
    const { pull, stream } = pieces(...Array<string>(100).fill('x'.repeat(1024)))

    const read = await readSnapshot(put(stream))

    expect(read).toEqual({ ok: false, error: 'size' })
    expect(pull.mock.calls.length).toBeLessThanOrEqual(10)
  })
})
