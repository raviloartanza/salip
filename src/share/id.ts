// The two secrets of a share as the browser handles them: the operator key, and the identifier in
// the scoreboard link (docs/SECURITY.md, Authentication and Authorization).
import { idOf, SHARE_ID } from '@/relay/id'

/** 32 random bytes, in hex. */
export const newKey = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')

export async function shareIdOf(key: string): Promise<string> {
  const bytes = Uint8Array.from(key.match(/../g)!, (pair) => parseInt(pair, 16))
  return idOf(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)))
}

/** Two groups of five, easy to type on a television. */
export const formatShareId = (id: string): string => `${id.slice(0, 5)}-${id.slice(5)}`

/** The identifier in a link, or in what somebody typed from one; null when it is none. */
export function parseShareId(text: string): string | null {
  const id = text.trim().toLowerCase().replace(/^(.{5})-/, '$1')
  return SHARE_ID.test(id) ? id : null
}
