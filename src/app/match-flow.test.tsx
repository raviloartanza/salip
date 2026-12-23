// @vitest-environment jsdom
// How a match ends, reopens, and makes room for the next one, from the application's controls.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The controls, without the motion: jsdom has none of the styles that it reads.
vi.mock('@/motion/use-motion', () => ({ useMotion: () => null }))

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
  await click(screen.getByRole('button', { name: 'Table' }))
}

const goTo = (name: 'Scoreboard' | 'Table') =>
  click(within(screen.getByRole('navigation', { name: 'Windows' })).getByRole('button', { name }))
const inView = () => (screen.queryByRole('main', { name: 'Scoreboard' }) ? 'Scoreboard' : 'Table')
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
const main = () => document.querySelector<HTMLButtonElement>('.bar-actions .main-button')
/** The question that "End match" opens. */
const question = () => screen.getByRole('dialog', { name: 'End match' })
const answer = (name: string) => press(within(question()).getByRole('button', { name }))
/** A control of the Match card, which is opened for it. */
async function control(name: string, role: 'button' | 'radio' = 'button') {
  if (!screen.queryByRole('dialog', { name: 'Match' })) {
    await click(screen.getByRole('button', { name: /^Match/ }))
  }
  return within(screen.getByRole('dialog', { name: 'Match' })).getByRole<HTMLButtonElement>(role, {
    name,
  })
}
async function end() {
  await press(main()!)
  await answer('End match')
}
const score = (player: string, round: number) =>
  screen.getByRole<HTMLInputElement>('textbox', { name: `${player}, round ${round}` })
const type = (input: HTMLInputElement, value: string) =>
  act(async () => {
    input.focus()
    fireEvent.change(input, { target: { value } })
  })
const stored = () => JSON.parse(localStorage.getItem('salip.match')!)
const blocks = () =>
  within(screen.getByRole('list', { name: 'Standings' }))
    .getAllByRole('listitem')
    .map((block) =>
      ['[data-name]', '[data-total]'].map((part) => block.querySelector(part)!.textContent).join(' '),
    )

describe('ending a match', () => {
  it('waits for a score', async () => {
    await open()
    expect(main()).toBeNull()

    await type(score('Player 1', 1), '0')

    expect(main()!.textContent).toBe('End match')
  })

  it('settles what is being typed, asks, and goes to the Scoreboard', async () => {
    await open()
    await type(score('Player 2', 1), '9')

    await press(main()!)

    expect(question().textContent).toContain('End the match? Scores are locked, and you can reopen it.')
    expect(document.activeElement?.textContent).toBe('Keep playing')
    await answer('Keep playing')
    expect(stored().status).toBe('live')
    expect(inView()).toBe('Table')

    await end()

    expect(stored().status).toBe('ended')
    expect(inView()).toBe('Scoreboard')
    await painted()
    expect(screen.getByTestId('board-announcement').textContent).toBe(
      'Final. Player 2 wins with 9. Player 1 0.',
    )
  })

  it('closes its question before it starts on the end, so that the press is answered at once', async () => {
    await open()
    await type(score('Player 1', 1), '4')
    await press(main()!)

    await click(within(question()).getByRole('button', { name: 'End match' }))

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(stored().status).toBe('live')
    await painted()
    expect(stored().status).toBe('ended')
  })

  it('is taken back with Reopen', async () => {
    await open()
    await type(score('Player 1', 1), '4')
    await end()
    await goTo('Table')

    await press(await control('Reopen'))

    expect(stored().status).toBe('live')
    expect(main()!.textContent).toBe('End match')
    await goTo('Scoreboard')
    expect(blocks()).toEqual(['Player 1 4', 'Player 2 0'])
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
    await end()
    await goTo('Table')
  }

  it('keeps the players in the order in which they stood, without their scores', async () => {
    await ended()

    await press(await control('Same players'))

    expect(stored()).toMatchObject({ status: 'live', roundCount: 10 })
    expect(stored().players.map((player: { name: string }) => player.name)).toEqual(['Dina', ''])
    await goTo('Scoreboard')
    expect(blocks()).toEqual(['Dina 0', 'Player 2 0'])
  })

  it('can be empty', async () => {
    await ended()

    await press(await control('Empty'))

    await goTo('Scoreboard')
    expect(blocks()).toEqual(['Player 1 0', 'Player 2 0'])
  })

  it('leaves the win rule locked while the match is ended, and keeps it', async () => {
    await open()
    await press(await control('Lowest wins', 'radio'))
    await type(score('Player 1', 1), '1')
    await end()
    await goTo('Table')

    expect((await control('Highest wins', 'radio')).matches(':disabled')).toBe(true)
    await press(await control('Empty'))

    expect(stored().winRule).toBe('lowest')
  })
})
