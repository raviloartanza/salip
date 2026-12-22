// The identifier of a share, as both sides write it. The server and the operator's browser each
// derive it from the operator key, so this file imports nothing.

/** 32 lower-case letters and digits that cannot be mistaken for one another: no i, l, o, or u. */
const ALPHABET = '0123456789abcdefghjkmnpqrstvwxyz'
const LENGTH = 10

export const SHARE_ID = new RegExp(`^[${ALPHABET}]{${LENGTH}}$`)

/** The first 50 bits of the SHA-256 hash of an operator key, five to a character. */
export function idOf(hash: Uint8Array): string {
  let id = ''
  let bits = 0
  let held = 0
  for (let at = 0; id.length < LENGTH; at++) {
    held = ((held << 8) | hash[at]) & 0xfff
    for (bits += 8; bits >= 5 && id.length < LENGTH; bits -= 5) {
      id += ALPHABET[(held >> (bits - 5)) & 31]
    }
  }
  return id
}
