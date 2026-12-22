// The body of a PUT, read no further than a snapshot may be long.
import type { Snapshot } from '@/match/model'
import { parseSnapshot } from '@/match/validate'
import { LIMITS } from './limits'

export type SnapshotRead = { ok: true; snapshot: Snapshot } | { ok: false; error: 'size' | 'invalid' }

const invalid = { ok: false, error: 'invalid' } as const
const tooLong = { ok: false, error: 'size' } as const

export async function readSnapshot(request: Request): Promise<SnapshotRead> {
  if (Number(request.headers.get('content-length')) > LIMITS.snapshotBytes) return tooLong
  const reader = request.body?.getReader()
  if (!reader) return invalid
  // Not cancelled when too long: that would destroy the connection before it is answered.
  const bytes = new Uint8Array(LIMITS.snapshotBytes)
  let length = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (length + value.byteLength > bytes.length) return tooLong
      bytes.set(value, length)
      length += value.byteLength
    }
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, length))
    const snapshot = parseSnapshot(JSON.parse(text))
    return snapshot ? { ok: true, snapshot } : invalid
  } catch {
    // Not UTF-8, not JSON, or broken off. Nothing of it is logged: it holds names.
    return invalid
  }
}
