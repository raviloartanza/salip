import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'
import { storedScript } from './stored-script'

/** Run the inline script against the few browser objects it touches. */
function run(getItem: (key: string) => string | null, hash = '') {
  const dataset: Record<string, string> = {}
  runInNewContext(storedScript, {
    localStorage: { getItem },
    location: { hash },
    document: { documentElement: { dataset } },
  })
  return Object.keys(dataset)
}

const blocked = () => {
  throw new Error('SecurityError')
}

describe('the script that runs before the first paint', () => {
  it('marks the page when there is a stored match', () => {
    expect(run((key) => (key === 'salip.match' ? '{}' : null))).toEqual(['stored'])
  })

  it('leaves the page alone on a first visit', () => {
    expect(run(() => null)).toEqual([])
    expect(run(blocked)).toEqual([])
  })

  // The server draws the Table; an address that asks for the Scoreboard must not flash it.
  it('marks the page that opens on the Scoreboard, also when storage is blocked', () => {
    expect(run(() => null, '#scoreboard')).toEqual(['scoreboard'])
    expect(run(() => '{}', '#scoreboard')).toEqual(['scoreboard', 'stored'])
    expect(run(blocked, '#scoreboard')).toEqual(['scoreboard'])
  })
})
