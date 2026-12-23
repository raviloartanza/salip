import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'
import { storedScript } from './stored-script'

const none = () => null
const blocked = () => {
  throw new Error('SecurityError')
}

/** Run the inline script against the few browser objects it touches. */
function run({
  local = none,
  session = none,
}: {
  local?: (key: string) => string | null
  session?: (key: string) => string | null
}) {
  const dataset: Record<string, string> = {}
  runInNewContext(storedScript, {
    localStorage: { getItem: local },
    sessionStorage: { getItem: session },
    document: { documentElement: { dataset } },
  })
  return Object.keys(dataset)
}

const match = (key: string) => (key === 'salip.match' ? '{}' : null)
const onTable = (key: string) => (key === 'salip.window' ? 'table' : null)

describe('the script that runs before the first paint', () => {
  it('marks the page when there is a stored match', () => {
    expect(run({ local: match })).toEqual(['stored'])
  })

  it('leaves the page alone on a first visit', () => {
    expect(run({})).toEqual([])
    expect(run({ local: blocked, session: blocked })).toEqual([])
  })

  // The server draws the Scoreboard; a reload on the Table must not flash it.
  it('marks the page that was on the Table, also when the other storage is blocked', () => {
    expect(run({ session: onTable })).toEqual(['table'])
    expect(run({ local: match, session: onTable })).toEqual(['table', 'stored'])
    expect(run({ local: blocked, session: onTable })).toEqual(['table'])
    expect(run({ local: match, session: blocked })).toEqual(['stored'])
  })
})
