import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'
import { themeScript } from './theme'

type Meta = { name?: string; content?: string; dataset: Record<string, string> }

/** Run the inline script against the few browser objects it touches. */
function run(storage: { getItem(key: string): string | null }) {
  const dataset: { theme?: string } = {}
  const head: Meta[] = []
  runInNewContext(themeScript, {
    localStorage: storage,
    document: {
      documentElement: { dataset },
      createElement: (): Meta => ({ dataset: {} }),
      head: { prepend: (meta: Meta) => head.unshift(meta) },
    },
  })
  return { theme: dataset.theme, head }
}

const stored = (value: string | null) =>
  run({ getItem: (key) => (key === 'salip.theme' ? value : null) })

describe('the theme script', () => {
  it('applies a stored dark mode to the page and the browser bars', () => {
    const page = stored('dark')

    expect(page.theme).toBe('dark')
    expect(page.head).toEqual([{ name: 'theme-color', content: '#120e0c', dataset: { mode: '' } }])
  })

  // Light is what the page is drawn in, whatever the device prefers: nothing is to be done.
  it.each([null, 'light', 'system', '"><script>'])('leaves the page light when %j is stored', (value) => {
    expect(stored(value)).toEqual({ theme: undefined, head: [] })
  })

  it('leaves the page light when storage is blocked', () => {
    const page = run({
      getItem: () => {
        throw new Error('SecurityError')
      },
    })

    expect(page).toEqual({ theme: undefined, head: [] })
  })
})
