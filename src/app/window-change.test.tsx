// @vitest-environment jsdom
// What lies on the screen while one window takes the place of the other. The motion itself is
// replaced: jsdom lays nothing out, and the end-to-end tests watch it move.
import { act, cleanup, createEvent, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Change = {
  to: 'scoreboard' | 'table'
  held: boolean
  handRef: { current: { at: number } }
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
/** The toggle, taken at `x` and moved; held until it is let go. */
function take(x: number) {
  const nav = screen.getByRole('navigation', { name: 'Windows' })
  let time = 1
  const at = (kind: 'pointerDown' | 'pointerMove' | 'pointerUp', to: number, after = 100) =>
    act(async () => {
      const pointer = { clientX: to, clientY: 0, pointerId: 1, button: 0, isPrimary: true }
      const event = createEvent[kind](nav, pointer)
      Object.defineProperty(event, 'timeStamp', { value: (time += after) })
      fireEvent(nav, event)
    })
  return {
    moveTo: async (to: number) => {
      await at('pointerDown', x)
      await at('pointerMove', to)
    },
    // Held still a while before it is let go: nothing is thrown.
    letGo: (to: number) => at('pointerUp', to, 800),
  }
}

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
  // `inert` styles everything in the window anew, which the Table is too large for: behind, it
  // takes no press by the stylesheet, and away it is hidden.
  it('never makes the Table inert', async () => {
    await started()
    await goTo('Scoreboard')
    expect(tableWindow().hasAttribute('inert')).toBe(false)

    await finish()

    expect(tableWindow().hasAttribute('inert')).toBe(false)
  })

  it('keeps the Scoreboard on the screen while it leaves, and takes its input away', async () => {
    await started()
    await goTo('Scoreboard')
    await finish()

    await goTo('Table')

    expect(change!.to).toBe('table')
    expect(boardWindow()!.hasAttribute('inert')).toBe(true)
    expect(tableWindow().hasAttribute('data-behind')).toBe(false)

    await finish()

    expect(boardWindow()).toBeUndefined()
  })

  it('keeps the Table on the screen while it leaves', async () => {
    await started()

    await goTo('Scoreboard')

    expect(tableWindow().hasAttribute('data-away')).toBe(false)
    expect(tableWindow().hasAttribute('data-behind')).toBe(true)
    expect(boardWindow()!.hasAttribute('inert')).toBe(false)

    await finish()

    expect(tableWindow().hasAttribute('data-away')).toBe(true)
  })

  it('turns round when asked back while it plays', async () => {
    await started()
    await goTo('Scoreboard')

    await goTo('Table')

    expect(change!.to).toBe('table')
    expect(tableWindow().hasAttribute('data-behind')).toBe(false)
  })

  it('plays nothing as the page opens in the window it was left in', async () => {
    await started()

    await open()

    expect(change).toBeNull()
    expect(tableWindow().hasAttribute('data-away')).toBe(false)
    expect(boardWindow()).toBeUndefined()
  })

  // A word is 112 px wide and the logo 40: 152 px from one side of the toggle to the other.
  const wide = () =>
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.classList.contains('dock-logo') ? 40 : 112
    })

  it('brings the other window with the drag, and has it follow', async () => {
    await started()
    wide()
    const hand = take(300)

    await hand.moveTo(262)

    expect(change).toMatchObject({ to: 'scoreboard', held: true })
    expect(change!.handRef.current.at).toBe(0.25)
    // What is looked into takes no input yet.
    expect(boardWindow()!.hasAttribute('inert')).toBe(true)
    expect(tableWindow().hasAttribute('data-behind')).toBe(false)
  })

  it('goes over where the toggle is let go past halfway', async () => {
    await started()
    wide()
    const hand = take(300)
    await hand.moveTo(200)

    await hand.letGo(200)

    expect(change).toMatchObject({ to: 'scoreboard', held: false })
    expect(boardWindow()!.hasAttribute('inert')).toBe(false)
  })

  it('goes back where the toggle is let go short of it', async () => {
    await started()
    wide()
    const hand = take(300)
    await hand.moveTo(262)

    await hand.letGo(262)

    expect(change).toMatchObject({ to: 'table', held: false })
    expect(tableWindow().hasAttribute('data-behind')).toBe(false)

    await finish()

    expect(boardWindow()).toBeUndefined()
  })

  it('changes the window only as the toggle is let go, under reduced motion', async () => {
    await started()
    wide()
    reduced = true
    const hand = take(300)
    await hand.moveTo(200)
    expect(change).toBeNull()
    expect(boardWindow()).toBeUndefined()

    await hand.letGo(200)

    expect(change).toBeNull()
    expect(tableWindow().hasAttribute('data-away')).toBe(true)
  })

  it('is at once for a visitor who asks for less motion', async () => {
    await started()
    reduced = true

    await goTo('Scoreboard')

    expect(change).toBeNull()
    expect(tableWindow().hasAttribute('data-away')).toBe(true)
  })
})
