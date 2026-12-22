import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'
import { storedScript } from './stored-script'

/** Run the inline script against the few browser objects it touches. */
function run(getItem: (key: string) => string | null) {
  const dataset: { stored?: string } = {}
  runInNewContext(storedScript, {
    localStorage: { getItem },
    document: { documentElement: { dataset } },
  })
  return 'stored' in dataset
}

describe('the script that looks for a stored match', () => {
  it('marks the page when there is one', () => {
    expect(run((key) => (key === 'salip.match' ? '{}' : null))).toBe(true)
  })

  it('leaves the page alone on a first visit', () => {
    expect(run(() => null)).toBe(false)
  })

  it('leaves the page alone when storage is blocked', () => {
    expect(
      run(() => {
        throw new Error('SecurityError')
      }),
    ).toBe(false)
  })
})
