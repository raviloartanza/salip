import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'
import { themeScript } from './theme'

type Meta = { name?: string; content?: string }

/** Run the inline script against the few browser objects it touches. */
function run(storage: { getItem(key: string): string | null }) {
  const dataset: { theme?: string } = {}
  const head: Meta[] = []
  runInNewContext(themeScript, {
    localStorage: storage,
    document: {
      documentElement: { dataset },
      createElement: (): Meta => ({}),
      head: { prepend: (meta: Meta) => head.unshift(meta) },
    },
  })
  return { theme: dataset.theme, head }
}

const stored = (value: string | null) =>
  run({ getItem: (key) => (key === 'salip.theme' ? value : null) })

describe('the theme script', () => {
  it.each([
    ['dark', '#120e0c'],
    ['light', '#ebe7df'],
  ])('applies a stored %s mode to the page and the browser bars', (mode, color) => {
    const page = stored(mode)

    expect(page.theme).toBe(mode)
    expect(page.head).toEqual([{ name: 'theme-color', content: color }])
  })

  it.each([null, 'system', '"><script>'])('leaves the system mode when %j is stored', (value) => {
    expect(stored(value)).toEqual({ theme: undefined, head: [] })
  })

  it('leaves the system mode when storage is blocked', () => {
    const page = run({
      getItem: () => {
        throw new Error('SecurityError')
      },
    })

    expect(page).toEqual({ theme: undefined, head: [] })
  })
})
