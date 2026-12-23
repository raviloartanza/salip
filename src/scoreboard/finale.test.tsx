// @vitest-environment jsdom
// When the Scoreboard plays the finale, and with what. The motion itself is replaced: jsdom lays
// nothing out, and the end-to-end tests watch it move.
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Snapshot } from '@/match/model'
import { createMemory } from './memory'
import { Scoreboard } from './scoreboard'
import { snapshotOf } from './testing'

type Played = { snapshot: Snapshot; hold: number; onDone: () => void }
let played: Played | null = null
let playing = 0

vi.mock('@/motion/use-motion', async () => {
  const { useEffect } = await import('react')
  const engine = {
    SettleMotion: () => null,
    FinaleMotion: (props: Played) => {
      useEffect(() => {
        played = props
        playing++
        return () => void playing--
        // One finale to one instance, as the engine's.
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [])
      return null
    },
  }
  return { useMotion: () => engine }
})

let reduced = false
let visibility: DocumentVisibilityState = 'visible'
let resize: () => void
let board = { width: 1440, height: 900 }
beforeEach(() => {
  played = null
  playing = 0
  reduced = false
  visibility = 'visible'
  board = { width: 1440, height: 900 }
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: reduced && query.includes('reduced'),
  }))
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resize = () => act(() => callback())
      }
      observe() {}
      disconnect() {}
    },
  )
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => board.width)
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(() => board.height)
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const rows = { Raka: [130], Dina: [145], Bimo: [98] }
const live = snapshotOf(rows)
const ended = snapshotOf(rows, { status: 'ended' })
const END = 'Final. Dina wins with 145. Raka 130. Bimo 98.'

const picture = () => document.querySelector('.before')
const said = () => screen.getByTestId('board-announcement').textContent
const frame = () => act(() => new Promise<void>((done) => requestAnimationFrame(() => done())))
const champion = () => screen.queryByRole('list', { name: 'Champion' })

/** A Scoreboard that sees its match end. */
function end(props: { hold?: number } = {}) {
  const view = render(<Scoreboard snapshot={live} {...props} />)
  resize?.()
  view.rerender(<Scoreboard snapshot={ended} {...props} />)
  return view
}

describe('the finale on the Scoreboard', () => {
  it('plays over the last picture, from the standings in their columns', () => {
    end({ hold: 0.9 })

    expect([played!.snapshot, played!.hold]).toEqual([ended, 0.9])
    const columns = [...picture()!.querySelectorAll('[data-name]')]
    expect(columns.map((name) => name.textContent)).toEqual(['Dina', 'Raka', 'Bimo'])
    expect(picture()!.getAttribute('aria-hidden')).toBe('true')
    expect(picture()!.hasAttribute('inert')).toBe(true)
    // The last picture is underneath, for a reader of the screen.
    expect(champion()).toBeTruthy()
  })

  it('says the end when it has played, and not before', async () => {
    end()
    await frame()
    expect(said()).toBe('')

    act(() => played!.onDone())
    await frame()

    expect(said()).toBe(END)
    expect(picture()).toBeNull()
    expect(playing).toBe(0)
  })

  it('plays in a view that was away when the match ended', () => {
    const memory = createMemory()
    memory.set(live)

    render(<Scoreboard snapshot={ended} memory={memory} />)

    expect(playing).toBe(1)
  })

  it('does not play in a view that opens on an ended match', () => {
    render(<Scoreboard snapshot={ended} />)

    expect(playing).toBe(0)
    expect(picture()).toBeNull()
  })

  it.each([
    ['the visitor asks for less motion', () => (reduced = true)],
    ['the tab is hidden', () => (visibility = 'hidden')],
  ])('is its last picture at once when %s', async (_, set) => {
    const view = render(<Scoreboard snapshot={live} />)
    set()

    view.rerender(<Scoreboard snapshot={ended} />)
    await frame()

    expect(playing).toBe(0)
    expect(picture()).toBeNull()
    expect(champion()).toBeTruthy()
    expect(said()).toBe(END)
  })

  it.each([
    [
      'the tab is hidden',
      () => {
        visibility = 'hidden'
        act(() => void document.dispatchEvent(new Event('visibilitychange')))
      },
    ],
    [
      'the device is turned',
      () => {
        board = { width: 900, height: 1440 }
        resize()
      },
    ],
  ])('goes to its last picture, and says it, when %s', async (_, happen) => {
    end()

    happen()
    await frame()

    expect(playing).toBe(0)
    expect(picture()).toBeNull()
    expect(said()).toBe(END)
  })

  it('goes on through a resize that changes nothing', () => {
    end()

    resize()

    expect(playing).toBe(1)
  })

  it.each([
    ['is reopened', live],
    ['is replaced by a new one', snapshotOf({ Sari: [], Agus: [] })],
    ['is replaced by an ended one', snapshotOf({ Sari: [1], Agus: [2] }, { status: 'ended' })],
  ])('stops when the match %s', async (_, next) => {
    const view = end()

    view.rerender(<Scoreboard snapshot={next} />)
    await frame()

    expect(playing).toBe(0)
    expect(picture()).toBeNull()
    expect(said()).toBe('')
  })

  it('is not played again by a view that comes back from leaving', () => {
    const view = end()

    view.rerender(<Scoreboard snapshot={ended} leaving />)
    view.rerender(<Scoreboard snapshot={ended} />)

    expect(playing).toBe(0)
    expect(picture()).toBeNull()
  })

  it('plays again when a reopened match is ended again', () => {
    const view = end()
    act(() => played!.onDone())

    view.rerender(<Scoreboard snapshot={live} />)
    view.rerender(<Scoreboard snapshot={ended} />)

    expect(playing).toBe(1)
    expect(picture()).toBeTruthy()
  })
})
