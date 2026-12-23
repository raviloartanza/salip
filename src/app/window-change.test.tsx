// @vitest-environment jsdom
// What lies on the screen while one window takes the place of the other. The motion itself is
// replaced: jsdom lays nothing out, and the end-to-end tests watch it move.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Change = {
  to: 'scoreboard' | 'table'
  held: boolean
  onDone: () => void
}
let change: Change | null = null

vi.mock('@/motion/use-motion', async () => {
  const { useEffect } = await import('react')
  const motion = {
    WindowMotion: (props: Change) => {
      useEffect(() => {
        change = props
        return () => void (change = null)
      })
      return null
    },
    SettleMotion: () => null,
    TableMotion: () => null,
    boardOf: () => null,
  }
  return { useMotion: () => motion }
})

let reduced = false
beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  // One store to a page, and a page to a test.
  vi.resetModules()
  change = null
  reduced = false
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: reduced && query.includes('reduced'),
    addEventListener() {},
    removeEventListener() {},
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function open() {
  cleanup()
  vi.resetModules()
  const { Application } = await import('./application')
  await act(async () => void render(<Application />))
}

const click = (name: string) =>
  act(async () => void fireEvent.click(screen.getByRole('button', { name })))
const goTo = (name: string) =>
  act(async () => {
    const windows = screen.getByRole('navigation', { name: 'Windows' })
    fireEvent.click(within(windows).getByRole('button', { name }))
  })
const boardWindow = () => document.querySelector('.board')?.closest<HTMLElement>('.window')
const tableWindow = () => document.querySelector('.station')!.closest<HTMLElement>('.window')!
const finish = () => act(async () => change!.onDone())

/** A match with a score in it, on the Table. */
async function started() {
  await open()
  await click('Table')
  await act(async () => {
    const score = screen.getByRole<HTMLInputElement>('textbox', { name: 'Player 1, round 1' })
    score.focus()
    fireEvent.change(score, { target: { value: '7' } })
  })
  if (change) await finish()
}

describe('a change of window', () => {
  it('keeps the Scoreboard on the screen while it leaves, and takes its input away', async () => {
    await started()
    await goTo('Scoreboard')
    await finish()

    await goTo('Table')

    expect(change!.to).toBe('table')
    expect(boardWindow()!.hasAttribute('inert')).toBe(true)
    expect(tableWindow().hasAttribute('inert')).toBe(false)

    await finish()

    expect(boardWindow()).toBeUndefined()
  })

  it('keeps the Table on the screen while it leaves', async () => {
    await started()

    await goTo('Scoreboard')

    expect(tableWindow().hasAttribute('data-away')).toBe(false)
    expect(tableWindow().hasAttribute('inert')).toBe(true)
    expect(boardWindow()!.hasAttribute('inert')).toBe(false)

    await finish()

    expect(tableWindow().hasAttribute('data-away')).toBe(true)
  })

  it('turns round when asked back while it plays', async () => {
    await started()
    await goTo('Scoreboard')

    await goTo('Table')

    expect(change!.to).toBe('table')
    expect(tableWindow().hasAttribute('inert')).toBe(false)
  })

  it('plays nothing as the page opens in the window it was left in', async () => {
    await started()

    await open()

    expect(change).toBeNull()
    expect(tableWindow().hasAttribute('data-away')).toBe(false)
    expect(boardWindow()).toBeUndefined()
  })

  it('is at once for a visitor who asks for less motion', async () => {
    await started()
    reduced = true

    await goTo('Scoreboard')

    expect(change).toBeNull()
    expect(tableWindow().hasAttribute('data-away')).toBe(true)
  })
})
