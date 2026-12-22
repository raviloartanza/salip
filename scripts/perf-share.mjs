// The share that test:perf measures the shared page of. Its key is fixed, so that the server script
// and the configuration of Lighthouse CI name the same link.
import { createHash } from 'node:crypto'
import { idOf } from '../src/relay/id.ts'

export const KEY = '5'.repeat(64)
export const ID = idOf(createHash('sha256').update(Buffer.from(KEY, 'hex')).digest())
