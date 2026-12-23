// @vitest-environment jsdom
// The two windows and the navbar, and the first visit.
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

const click = (element: HTMLElement, detail = 1) =>
  act(async () => {
    element.focus()
    fireEvent.click(element, { detail })
  })
const button = (name: string) => screen.getByRole('button', { name })
const navbar = () => screen.queryByRole('navigation', { name: 'Windows' })
const goTo = (name: string) => click(within(navbar()!).getByRole('button', { name }))
const scoreboard = () => screen.queryByRole('main', { name: 'Scoreboard' })
const score = (player: string, round: number) =>
  screen.getByRole<HTMLInputElement>('textbox', { name: `${player}, round ${round}` })
const type = (input: HTMLInputElement, value: string) =>
  act(async () => {
    input.focus()
    fireEvent.change(input, { target: { value } })
  })
/** The Table is there all along, and takes no input while it is away. */
const tableAway = () => document.getElementById('panel-table')!.closest('.window')!.hasAttribute('inert')

describe('a first visit', () => {
  it('opens on the Scoreboard, with one way on in the place of the navbar', async () => {
    await open()

    expect(scoreboard()).not.toBeNull()
    expect(tableAway()).toBe(true)
    expect(button('Enter scores')).toBeTruthy()
    expect(navbar()).toBeNull()
  })

  it('leads to the Table, and by keyboard to the first name', async () => {
    await open()

    await click(button('Enter scores'), 0)

    expect(tableAway()).toBe(false)
    expect(scoreboard()).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Name of player 1' }))
  })

  it('gives way to the navbar once the match holds a score', async () => {
    await open()
    await click(button('Enter scores'))
    await goTo('Scoreboard')
    expect(navbar()).toBeNull()

    await click(button('Enter scores'))
    await type(score('Player 1', 1), '0')
    await goTo('Scoreboard')

    expect(screen.queryByRole('button', { name: 'Enter scores' })).toBeNull()
    expect(navbar()).not.toBeNull()
  })
})

describe('the navbar', () => {
  async function playing() {
    await open()
    await click(button('Enter scores'))
    await type(score('Player 2', 1), '9')
  }
  const current = () =>
    within(navbar()!)
      .getAllByRole('button')
      .filter((word) => word.hasAttribute('aria-current'))
      .map((word) => word.textContent)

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

  it('leaves on the Scoreboard after 3 seconds, and stays on the Table', async () => {
    await playing()
    vi.useFakeTimers()
    const away = () => navbar()!.closest('[data-away]') !== null
    fireEvent.pointerMove(document.body)

    act(() => void vi.advanceTimersByTime(3000))
    expect(away()).toBe(false)

    await goTo('Scoreboard')
    act(() => void fireEvent.pointerDown(document.body))
    act(() => void vi.advanceTimersByTime(3000))
    expect(away()).toBe(true)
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
    const live = () => screen.getByText('Live')
    await open()
    await click(button('Enter scores'))
    await act(async () => {
      fireEvent.change(screen.getByRole('textbox', { name: 'Name of player 1' }), {
        target: { value: 'Raka' },
      })
    })
    await click(share('Start sharing'))
    await vi.waitFor(() => expect(live()).toBeTruthy())

    await open()
    await vi.waitFor(() => expect(live()).toBeTruthy())

    expect(new Set(server.log())).toEqual(new Set(['PUT Raka']))
  })
})
