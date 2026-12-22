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
  history.replaceState(null, '', '/')
  // One store to a page, and a page to a test.
  vi.resetModules()
})
afterEach(cleanup)

async function open() {
  const { Application } = await import('./application')
  await act(async () => void render(<Application />))
}

/** The control stands in the top bar and, for a phone, in the bottom bar. */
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
const lanes = () =>
  within(screen.getByRole('list', { name: 'Standings' }))
    .getAllByRole('listitem')
    .map((lane) =>
      ['[data-name]', '[data-total]'].map((part) => lane.querySelector(part)!.textContent).join(' '),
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
    expect(location.hash).toBe('')

    await press(control('End match'))
    await answer('End match')

    expect(stored().status).toBe('ended')
    expect(location.hash).toBe('#scoreboard')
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

    await press(control('Reopen'))

    expect(stored().status).toBe('live')
    expect(control('End match').disabled).toBe(false)
    expect(lanes()).toEqual(['Player 1 4', 'Player 2 0'])
  })
})

describe('a new match', () => {
  async function ended() {
    await open()
    await act(async () => {
      fireEvent.change(screen.getByRole('textbox', { name: 'Match name' }), {
        target: { value: 'Friday' },
      })
      fireEvent.change(screen.getByRole('textbox', { name: 'Name of player 2' }), {
        target: { value: 'Dina' },
      })
    })
    await type(score('Dina', 1), '9')
    await press(control('End match'))
    await answer('End match')
  }

  it('keeps the players in the order in which they stood, without their scores', async () => {
    await ended()

    // Offered on the last picture, and in the menu.
    await press(within(screen.getByRole('main', { name: 'Scoreboard' })).getByRole('button', { name: 'New match' }))
    expect(dialog().textContent).toContain('Start a new match? The scores of this one are lost.')
    expect(document.activeElement?.textContent).toBe('Keep')
    await answer('Same players')

    expect(stored()).toMatchObject({ name: '', status: 'live', roundCount: 20 })
    expect(stored().players.map((player: { name: string }) => player.name)).toEqual(['Dina', ''])
    expect(lanes()).toEqual(['Dina 0', 'Player 2 0'])
  })

  it('can be empty, from the menu', async () => {
    await ended()

    await press(menu('button', 'New match'))
    await answer('Empty match')

    expect(lanes()).toEqual(['Player 1 0', 'Player 2 0'])
    expect(stored().name).toBe('')
  })

  it('does not ask to lose scores where there are none', async () => {
    await open()

    await press(menu('button', 'New match'))

    expect(dialog().textContent).toContain('Start a new match? The name and players of this one are lost.')
  })

  it('leaves the win rule locked while the match is ended, and keeps it', async () => {
    await open()
    await press(menu('radio', 'Lowest wins'))
    await type(score('Player 1', 1), '1')
    await press(control('End match'))
    await answer('End match')

    expect(menu('radio', 'Highest wins').matches(':disabled')).toBe(true)
    await press(menu('button', 'New match'))
    await answer('Empty match')

    expect(stored().winRule).toBe('lowest')
  })
})
