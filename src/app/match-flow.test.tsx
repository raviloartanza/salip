// @vitest-environment jsdom
// How a match ends, reopens, and makes room for the next one, from the application's controls.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The controls, without the motion: jsdom has none of the styles that it reads.
vi.mock('@/motion/use-motion', () => ({ useMotion: () => null }))

HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true
}
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  // One store to a page, and a page to a test.
  vi.resetModules()
})
afterEach(cleanup)

/** Opens the application, and goes on to the Table. */
async function open() {
  const { Application } = await import('./application')
  await act(async () => void render(<Application />))
  await click(screen.getByRole('button', { name: 'Enter scores' }))
}

const goTo = (name: 'Scoreboard' | 'Table') =>
  click(within(screen.getByRole('navigation', { name: 'Windows' })).getByRole('button', { name }))
const inView = () => (screen.queryByRole('main', { name: 'Scoreboard' }) ? 'Scoreboard' : 'Table')
/** A control of the Table window. */
const control = (name: string) =>
  within(document.querySelector('header')!).getByRole<HTMLButtonElement>('button', { name })
const click = (element: HTMLElement) =>
  act(async () => {
    element.focus()
    fireEvent.click(element)
  })
/** The work that a press sets off runs once the answer to it has been painted. */
const painted = () => act(() => new Promise((done) => requestAnimationFrame(() => setTimeout(done))))
const press = async (element: HTMLElement) => {
  await click(element)
  await painted()
}
const dialog = () => screen.getByRole('dialog', { name: /\?/ })
/** The menu is closed here, so what is in it is hidden from a role query. */
const menu = (role: 'button' | 'radio', name: string) =>
  within(document.getElementById('menu')!).getByRole(role, { name, hidden: true })
const answer = (name: string) => press(within(dialog()).getByRole('button', { name }))
const score = (player: string, round: number) =>
  screen.getByRole<HTMLInputElement>('textbox', { name: `${player}, round ${round}` })
const type = (input: HTMLInputElement, value: string) =>
  act(async () => {
    input.focus()
    fireEvent.change(input, { target: { value } })
  })
const stored = () => JSON.parse(localStorage.getItem('salip.match')!)
const columns = () =>
  within(screen.getByRole('list', { name: 'Standings' }))
    .getAllByRole('listitem')
    .map((column) =>
      ['[data-name]', '[data-total]'].map((part) => column.querySelector(part)!.textContent).join(' '),
    )

describe('ending a match', () => {
  it('waits for a score', async () => {
    await open()
    expect(control('End match').disabled).toBe(true)

    await type(score('Player 1', 1), '0')

    expect(control('End match').disabled).toBe(false)
  })

  it('settles what is being typed, asks, and goes to the Scoreboard', async () => {
    await open()
    await type(score('Player 2', 1), '9')

    await press(control('End match'))

    expect(dialog().textContent).toContain('End the match? Scores are locked, and you can reopen it.')
    expect(document.activeElement?.textContent).toBe('Keep playing')
    await answer('Keep playing')
    expect(stored().status).toBe('live')
    expect(inView()).toBe('Table')

    await press(control('End match'))
    await answer('End match')

    expect(stored().status).toBe('ended')
    expect(inView()).toBe('Scoreboard')
    await painted()
    expect(screen.getByTestId('board-announcement').textContent).toBe(
      'Final. Player 2 wins with 9. Player 1 0.',
    )
    expect(screen.queryAllByRole('button', { name: 'End match' })).toEqual([])
  })

  it('closes its question before it starts on the end, so that the press is answered at once', async () => {
    await open()
    await type(score('Player 1', 1), '4')
    await press(control('End match'))

    await click(within(dialog()).getByRole('button', { name: 'End match' }))

    expect(document.querySelector('dialog.dialog')).toBeNull()
    expect(stored().status).toBe('live')
    await painted()
    expect(stored().status).toBe('ended')
  })

  it('is taken back with Reopen', async () => {
    await open()
    await type(score('Player 1', 1), '4')
    await press(control('End match'))
    await answer('End match')

    await goTo('Table')

    await press(control('Reopen'))

    expect(stored().status).toBe('live')
    expect(control('End match').disabled).toBe(false)
    await goTo('Scoreboard')
    expect(columns()).toEqual(['Player 1 4', 'Player 2 0'])
  })
})

describe('a new match', () => {
  async function ended() {
    await open()
    await act(async () => {
      fireEvent.change(screen.getByRole('textbox', { name: 'Name of player 2' }), {
        target: { value: 'Dina' },
      })
    })
    await type(score('Dina', 1), '9')
    await press(control('End match'))
    await answer('End match')
    await goTo('Table')
  }

  it('keeps the players in the order in which they stood, without their scores', async () => {
    await ended()

    // Offered under the locked scores, and in the menu.
    await press(within(screen.getByRole('main')).getByRole('button', { name: 'New match' }))
    expect(dialog().textContent).toContain('Start a new match? The scores of this one are lost.')
    expect(document.activeElement?.textContent).toBe('Keep')
    await answer('Same players')

    expect(stored()).toMatchObject({ status: 'live', roundCount: 20 })
    expect(stored().players.map((player: { name: string }) => player.name)).toEqual(['Dina', ''])
    await goTo('Scoreboard')
    expect(columns()).toEqual(['Dina 0', 'Player 2 0'])
  })

  it('can be empty, from the menu', async () => {
    await ended()

    await press(menu('button', 'New match'))
    await answer('Empty match')

    await goTo('Scoreboard')
    expect(columns()).toEqual(['Player 1 0', 'Player 2 0'])
  })

  it('does not ask to lose scores where there are none', async () => {
    await open()

    await press(menu('button', 'New match'))

    expect(dialog().textContent).toContain('Start a new match? The players of this one are lost.')
  })

  it('leaves the win rule locked while the match is ended, and keeps it', async () => {
    await open()
    await press(menu('radio', 'Lowest wins'))
    await type(score('Player 1', 1), '1')
    await press(control('End match'))
    await answer('End match')
    await goTo('Table')

    expect(menu('radio', 'Highest wins').matches(':disabled')).toBe(true)
    await press(menu('button', 'New match'))
    await answer('Empty match')

    expect(stored().winRule).toBe('lowest')
  })
})
