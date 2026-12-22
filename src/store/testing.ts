// Stand-ins for the browser's storage and tab channel, for the tests.
import type { Channel } from './store'

export function memoryStorage(initial: Record<string, string> = {}): Storage {
  const items = new Map(Object.entries(initial))
  return {
    get length() {
      return items.size
    },
    key: (index) => [...items.keys()][index] ?? null,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, String(value)),
    removeItem: (key) => void items.delete(key),
    clear: () => items.clear(),
  }
}

/** Each call connects one more tab. A message reaches every tab but its sender, at once. */
export function fakeChannels(): () => Channel {
  const tabs: Channel[] = []
  return () => {
    const tab: Channel = {
      onmessage: null,
      postMessage(message) {
        for (const other of tabs) {
          if (other !== tab) other.onmessage?.(new MessageEvent('message', { data: structuredClone(message) }))
        }
      },
    }
    tabs.push(tab)
    return tab
  }
}
