// Who a request comes from, for the limits of docs/SECURITY.md. The application listens on this
// machine only, so nobody but the tunnel sets the header.
import { isIP } from 'node:net'

/** Every request without an address, as a local run or a test makes it. */
const LOCAL = 'local'

export function visitorOf(headers: Headers): string {
  const address = headers.get('cf-connecting-ip') ?? ''
  const family = isIP(address)
  if (family === 4) return address
  return family === 6 ? network(address) : LOCAL
}

/** An IPv6 address by its first 64 bits: one visitor holds all the addresses below them. */
function network(address: string): string {
  const bare = address.split('%')[0].toLowerCase()
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(bare)
  if (mapped) return mapped[1]
  // An IPv4 ending stands for two groups, both below the first 64 bits.
  const [head, tail] = bare.replace(/\d+\.\d+\.\d+\.\d+$/, '0:0').split('::')
  const groups = head ? head.split(':') : []
  if (tail !== undefined) {
    const after = tail ? tail.split(':') : []
    groups.push(...Array<string>(8 - groups.length - after.length).fill('0'), ...after)
  }
  return groups
    .slice(0, 4)
    .map((group) => parseInt(group, 16).toString(16))
    .join(':')
}
