// @vitest-environment jsdom
// The two windows and the toggle, and the first visit.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeServer } from '@/share/testing'

// The controls, without the motion: jsdom has none of the styles that it reads.
vi.mock('@/motion/use-motion', () => ({ useMotion: () => null }))

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  // One store to a page, and a page to a test.
  vi.resetModules()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

/** The application as it loads, and loads again. */
async function open() {
  cleanup()
  vi.resetModules()
  const { Application } = await import('./application')
  await act(async () => void render(<Application />))
}

const click = (element: HTMLElement) =>
  act(async () => {
    element.focus()
    fireEvent.click(element)
  })
const toggle = () => screen.getByRole('navigation', { name: 'Windows' })
const word = (name: string) => within(toggle()).getByRole('button', { name })
const goTo = (name: string) => click(word(name))
const scoreboard = () => screen.queryByRole('main', { name: 'Scoreboard' })
const score = (player: string, round: number) =>
  screen.getByRole<HTMLInputElement>('textbox', { name: `${player}, round ${round}` })
const type = (input: HTMLInputElement, value: string) =>
  act(async () => {
    input.focus()
    fireEvent.change(input, { target: { value } })
  })
/** The Table is there all along, behind the Scoreboard while it is not the window in view. */
const tableAway = () =>
  document.querySelector('.station')!.closest('.window')!.hasAttribute('data-behind')
const together = () => toggle().closest('.dock')!.hasAttribute('data-rest')
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms))
const current = () =>
  within(toggle())
    .getAllByRole('button')
    .filter((button) => button.hasAttribute('aria-current'))
    .map((button) => button.textContent)

describe('a first visit', () => {
  it('opens on the Scoreboard, with the toggle and the word Table calling', async () => {
    await open()

    expect(scoreboard()).not.toBeNull()
    expect(tableAway()).toBe(true)
    expect(current()).toEqual(['Scoreboard'])
    expect(word('Table').hasAttribute('data-call')).toBe(true)
    expect(screen.queryByRole('button', { name: 'Enter scores' })).toBeNull()
  })

  it('calls three times, and again at the next movement', async () => {
    await open()

    // What the stylesheet plays is over. React knows the event by this name in jsdom.
    act(() => void fireEvent(word('Table'), new Event('webkitAnimationEnd', { bubbles: true })))
    expect(word('Table').hasAttribute('data-call')).toBe(false)

    act(() => void fireEvent.pointerMove(document.body))
    expect(word('Table').hasAttribute('data-call')).toBe(true)
  })

  it('keeps the toggle open until the match holds a score, and no longer calls then', async () => {
    await open()
    vi.useFakeTimers()

    wait(10_000)
    expect(together()).toBe(false)

    await goTo('Table')
    await type(score('Player 1', 1), '0')
    await goTo('Scoreboard')

    expect(word('Table').hasAttribute('data-call')).toBe(false)
    act(() => void fireEvent.pointerMove(document.body))
    act(() => (document.activeElement as HTMLElement).blur())
    wait(3000)
    expect(together()).toBe(true)
  })
})

describe('the toggle', () => {
  async function playing() {
    await open()
    await goTo('Table')
    await type(score('Player 2', 1), '9')
  }

  it('switches the windows, and says which is in view', async () => {
    await playing()
    expect(current()).toEqual(['Table'])

    await goTo('Scoreboard')

    expect(current()).toEqual(['Scoreboard'])
    expect(scoreboard()).not.toBeNull()
    expect(tableAway()).toBe(true)
    expect(
      within(screen.getByRole('list', { name: 'Standings' })).getAllByRole('listitem')[0].textContent,
    ).toBe('1LeaderPlayer 29')

    await goTo('Table')
    expect(score('Player 2', 1).value).toBe('9')
  })

  it('draws together on the Scoreboard after 3 seconds, and stays on the Table', async () => {
    await playing()
    vi.useFakeTimers()
    fireEvent.pointerMove(document.body)

    wait(3000)
    expect(together()).toBe(false)

    await goTo('Scoreboard')
    act(() => (document.activeElement as HTMLElement).blur())
    act(() => void fireEvent.keyDown(document.body, { key: 'Shift' }))
    wait(3000)
    expect(together()).toBe(true)
  })

  it('keeps a reload in the window that was in view', async () => {
    await playing()

    await open()
    expect(tableAway()).toBe(false)
    expect(scoreboard()).toBeNull()

    await goTo('Scoreboard')
    await open()
    expect(scoreboard()).not.toBeNull()
  })
})

describe('a running share', () => {
  // The first visit that stands in while the page loads would be sent as an empty match.
  it('is sent nothing but the match of this browser', async () => {
    const server = fakeServer()
    vi.stubGlobal('fetch', server.fetch)
    const share = (name: string) => screen.getByRole('button', { name, hidden: true })
    const live = () => screen.getByRole('button', { name: /^Share Live/, hidden: true })
    await open()
    await goTo('Table')
    await act(async () => {
      fireEvent.change(screen.getByRole('textbox', { name: 'Name of player 1' }), {
        target: { value: 'Raka' },
      })
    })
    await click(screen.getByRole('button', { name: /^Share/, hidden: true }))
    await click(share('Start sharing'))
    await vi.waitFor(() => expect(live()).toBeTruthy())

    await open()
    await vi.waitFor(() => expect(live()).toBeTruthy())

    expect(new Set(server.log())).toEqual(new Set(['PUT Raka']))
  })
})
