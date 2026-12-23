// @vitest-environment jsdom
// When the Scoreboard plays a settle, and with what. The motion itself is replaced: jsdom lays
// nothing out, and the end-to-end tests watch it move.
import { act, cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Snapshot } from '@/match/model'
import { createMemory } from './memory'
import { Scoreboard } from './scoreboard'
import { snapshotOf } from './testing'

type Played = { from: Snapshot; to: Snapshot; held: boolean; onDone: () => void }
let played: Played | null = null
let playing = 0

vi.mock('@/motion/use-motion', async () => {
  const { useEffect } = await import('react')
  return {
    useMotion: () => ({
      FinaleMotion: () => null,
      SettleMotion: (props: Played) => {
        played = props
        useEffect(() => {
          playing++
          return () => void playing--
          // One settle to one instance, as the engine's.
        }, [])
        return null
      },
    }),
  }
})

let reduced = false
let visibility: DocumentVisibilityState = 'visible'
beforeEach(() => {
  played = null
  playing = 0
  reduced = false
  visibility = 'visible'
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: reduced && query.includes('reduced'),
  }))
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const before = snapshotOf({ Raka: [20], Dina: [10] })
const after = snapshotOf({ Raka: [20], Dina: [30] })
const later = snapshotOf({ Raka: [50], Dina: [30] })

const picture = () => document.querySelector('.before')
const pictured = () =>
  [...picture()!.querySelectorAll('[data-name]')].map((name) => name.textContent)
const standings = () =>
  within(screen.getByRole('list', { name: 'Standings' }))
    .getAllByRole('listitem')
    .map((block) => block.querySelector('[data-name]')!.textContent)

describe('a settle on the Scoreboard', () => {
  it('plays from what was last drawn, which is shown over the new standings meanwhile', () => {
    const view = render(<Scoreboard snapshot={before} />)
    expect(picture()).toBeNull()

    view.rerender(<Scoreboard snapshot={after} />)

    expect(standings()).toEqual(['Dina', 'Raka'])
    expect(pictured()).toEqual(['Raka', 'Dina'])
    expect([played!.from, played!.to, played!.held]).toEqual([before, after, false])
  })

  it('is read once: a reader of the screen finds neither the old picture nor its blocks', () => {
    const view = render(<Scoreboard snapshot={before} />)

    view.rerender(<Scoreboard snapshot={after} />)

    expect(picture()!.getAttribute('aria-hidden')).toBe('true')
    expect(picture()!.hasAttribute('inert')).toBe(true)
    expect(screen.getAllByRole('list')).toHaveLength(1)
    expect(screen.getByTestId('board-announcement').textContent).toBe(
      'Dina leads with 30. Raka 20.',
    )
  })

  it('takes the picture away once it has played', () => {
    const view = render(<Scoreboard snapshot={before} />)
    view.rerender(<Scoreboard snapshot={after} />)

    act(() => played!.onDone())

    expect(picture()).toBeNull()
    expect(playing).toBe(0)
  })

  it('ends the running one for a settle that arrives during it', () => {
    const view = render(<Scoreboard snapshot={before} />)
    view.rerender(<Scoreboard snapshot={after} />)

    view.rerender(<Scoreboard snapshot={later} />)

    expect(playing).toBe(1)
    expect([played!.from, played!.to]).toEqual([after, later])
    expect(pictured()).toEqual(['Dina', 'Raka'])
  })

  it('plays a rename that arrives during a settle from the standings the settle was for', () => {
    const view = render(<Scoreboard snapshot={before} />)
    view.rerender(<Scoreboard snapshot={after} />)
    // The same match and the same scores, with one name changed.
    const renamed = {
      ...after,
      standings: after.standings.map((row) =>
        row.name === 'Dina' ? { ...row, name: 'Dinda' } : row,
      ),
    }

    view.rerender(<Scoreboard snapshot={renamed} />)

    expect(playing).toBe(1)
    expect([played!.from, played!.to]).toEqual([after, renamed])
    expect(standings()).toEqual(['Dinda', 'Raka'])
  })

  it('waits with what settled while it was away until its window has arrived', () => {
    const memory = createMemory()
    memory.set(before)

    const view = render(<Scoreboard snapshot={after} memory={memory} held />)

    // The standings arrive as they were last seen.
    expect(pictured()).toEqual(['Raka', 'Dina'])
    expect([played!.from, played!.held]).toEqual([before, true])
    expect(memory.get()).toBe(before)

    view.rerender(<Scoreboard snapshot={after} memory={memory} />)

    expect(played!.held).toBe(false)
    expect(playing).toBe(1)
    expect(memory.get()).toBe(after)
  })

  it('keeps what it has not shown for the next time, where the window turns back', () => {
    const memory = createMemory()
    memory.set(before)
    const view = render(<Scoreboard snapshot={after} memory={memory} held />)

    view.rerender(<Scoreboard snapshot={after} memory={memory} leaving />)

    expect(picture()).toBeNull()
    expect(memory.get()).toBe(before)
  })

  it('does not raise its blocks where its window brings them', () => {
    render(<Scoreboard snapshot={after} memory={createMemory()} held />)

    expect(document.querySelector('[data-rise]')).toBeNull()
  })

  it.each([
    ['the visitor asks for less motion', () => (reduced = true)],
    ['the tab is hidden', () => (visibility = 'hidden')],
  ])('changes at once when %s', (_, set) => {
    const view = render(<Scoreboard snapshot={before} />)
    set()

    view.rerender(<Scoreboard snapshot={after} />)

    expect(picture()).toBeNull()
    expect(standings()).toEqual(['Dina', 'Raka'])
  })

  it('goes to its end when the tab is hidden', () => {
    const view = render(<Scoreboard snapshot={before} />)
    view.rerender(<Scoreboard snapshot={after} />)

    visibility = 'hidden'
    act(() => void document.dispatchEvent(new Event('visibilitychange')))

    expect(picture()).toBeNull()
  })

  it('goes to its end in a view that is leaving', () => {
    const view = render(<Scoreboard snapshot={before} />)
    view.rerender(<Scoreboard snapshot={after} />)

    view.rerender(<Scoreboard snapshot={after} leaving />)

    expect(picture()).toBeNull()
  })

  it('has nothing to play for a match that takes its place', () => {
    const view = render(<Scoreboard snapshot={before} />)

    view.rerender(<Scoreboard snapshot={snapshotOf({ Bimo: [1], Sari: [2] })} />)

    expect(picture()).toBeNull()
  })
})
