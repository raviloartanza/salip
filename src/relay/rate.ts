export type Rate = { count: number; windowMs: number }

/**
 * At most `count` calls for a key within any `windowMs`. A refused call is not counted. It remembers
 * at most `keys` keys, so that it cannot grow without end.
 */
export function rateLimiter({ count, windowMs }: Rate, keys: number): (key: string) => boolean {
  const calls = new Map<string, number[]>()
  return (key) => {
    const now = Date.now()
    const recent = calls.get(key)?.filter((at) => now - at < windowMs) ?? []
    if (recent.length >= count) return false
    recent.push(now)
    // The map keeps the order of insertion: the key unused for the longest makes room.
    calls.delete(key)
    calls.set(key, recent)
    if (calls.size > keys) calls.delete(calls.keys().next().value!)
    return true
  }
}
