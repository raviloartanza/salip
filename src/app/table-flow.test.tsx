// @vitest-environment jsdom
// The Table as a whole: the bar and its cards, the board, Undo, and the call of the Scoreboard.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The controls, without the motion: jsdom has none of the styles that it reads.
vi.mock('@/motion/use-motion', () => ({ useMotion: () => null }))

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.resetModules()
})
afterEach(cleanup)

/** The work that a press sets off runs once the answer to it has been painted. */
const painted = () => act(() => new Promise((done) => requestAnimationFrame(() => setTimeout(done))))
const click = async (element: HTMLElement, detail = 1) => {
  await act(async () => {
    element.focus()
    fireEvent.click(element, { detail })
  })
  await painted()
}
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name })
const press = (name: string | RegExp) => click(button(name))

/** Opens the application, and goes on to the Table. */
async function open({ callsScoreboard = false } = {}) {
  if (!callsScoreboard) localStorage.setItem('salip.after-round', 'off')
  const { Application } = await import('./application')
  await act(async () => void render(<Application />))
  await press('Table')
}

const PARTS = { Match: /^Match/, Share: /^Share/, Settings: /^Settings/ }
const part = (name: keyof typeof PARTS) => button(PARTS[name])
const card = (name: string) => within(screen.getByRole('dialog', { name }))
const openCard = async (name: 'Match' | 'Share' | 'Settings') => {
  await click(part(name))
  return card(name)
}

const score = (player: string, round: number) =>
  screen.getByRole<HTMLInputElement>('textbox', { name: `${player}, round ${round}` })
const type = (input: HTMLInputElement, value: string) =>
  act(async () => {
    input.focus()
    fireEvent.change(input, { target: { value } })
  })
const key = (name: string, init: object = {}) => {
  let taken = false
  act(() => void (taken = !fireEvent.keyDown(document.activeElement!, { key: name, ...init })))
  return taken
}
const enter = async (player: string, round: number, value: string) => {
  await type(score(player, round), value)
  key('Enter')
  await painted()
}
const undoKey = () => key('z', { ctrlKey: true })
const blur = () => act(async () => (document.activeElement as HTMLElement).blur())

const stored = () => JSON.parse(localStorage.getItem('salip.match')!)
const names = () => stored().players.map((player: { name: string }) => player.name)
const message = () => document.querySelector<HTMLElement>('.message')
/** jsdom cannot open a popover, and counts what is in a closed one as hidden. */
const inMessage = (name: string) =>
  within(message()!).getByRole('button', { name, hidden: true })
const rows = () =>
  [...document.querySelectorAll('tbody tr[data-player]')].map((row) => {
    const name = row.querySelector<HTMLInputElement>('[data-name]')!
    const text = (part: string) =>
      row.querySelector(`[data-${part}] .flap-said`)?.textContent ??
      row.querySelector(`[data-${part}]`)!.textContent
    return `${text('rank')} ${name.value || name.placeholder} ${text('total')}`
  })
const under = (player: number) =>
  document.querySelectorAll('tbody tr[data-player] [data-distance]')[player].textContent
/** Which window the operator has in view. */
const inView = () =>
  document.querySelector('.window:not([inert], [data-behind]) main')!.getAttribute('aria-label')

describe('the bar', () => {
  it('has three parts, each with its present value', async () => {
    await open()

    expect(part('Match').textContent).toContain('Highest wins, 10 rounds')
    expect(part('Share').textContent).toContain('Off')
    expect(part('Settings').textContent).toContain('Light')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('tab')).toBeNull()
  })

  it('opens one card at a time, and closes it by Escape, by its part, or by a press beside it', async () => {
    await open()

    await openCard('Match')
    expect(part('Match').getAttribute('aria-expanded')).toBe('true')
    await openCard('Settings')
    expect(screen.getAllByRole('dialog')).toHaveLength(1)

    key('Escape')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(part('Settings'))

    await openCard('Settings')
    await click(part('Settings'))
    expect(screen.queryByRole('dialog')).toBeNull()

    await openCard('Settings')
    await act(async () => void fireEvent.pointerDown(document.body))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('keeps each control in the card of its part', async () => {
    await open()

    const match = await openCard('Match')
    expect(match.getByRole('radio', { name: 'Lowest wins' })).toBeTruthy()
    expect(match.getByRole('textbox', { name: 'Number of rounds' })).toBeTruthy()
    for (const name of ['Same players', 'Empty', 'Export CSV', 'Import CSV']) {
      expect(match.getByRole('button', { name }), name).toBeTruthy()
    }
    expect(match.queryByRole('button', { name: 'Reopen' })).toBeNull()

    const share = await openCard('Share')
    expect(share.getByRole('button', { name: 'Start sharing' })).toBeTruthy()

    const settings = await openCard('Settings')
    expect(settings.getByRole('radio', { name: 'Dark' })).toBeTruthy()
    expect(
      settings.getByRole<HTMLInputElement>('switch', {
        name: 'Show the Scoreboard after each round',
      }).checked,
    ).toBe(false)
    const report = settings.getByRole('link', { name: 'Report a problem, opens beside Salip' })
    expect(report.getAttribute('href')).toBe('https://piloo.site/#contacts')
    expect(report.getAttribute('target')).toBe('_blank')
    // Fullscreen is beside the toggle, and nowhere else.
    expect(screen.getAllByRole('button', { name: 'Fullscreen' })).toHaveLength(1)
  })
})

describe('the main button', () => {
  const main = () => document.querySelector('.bar-actions .main-button')

  it('is not there before the first score, then ends the match after a question', async () => {
    await open()
    expect(main()).toBeNull()

    await enter('Player 1', 1, '4')
    expect(main()!.textContent).toBe('End match')

    await press('End match')
    const question = card('End match')
    expect(screen.getByRole('dialog').textContent).toContain(
      'End the match? Scores are locked, and you can reopen it.',
    )
    expect(document.activeElement?.textContent).toBe('Keep playing')
    await click(question.getByRole('button', { name: 'Keep playing' }))
    expect(stored().status).toBe('live')

    await press('End match')
    await click(card('End match').getByRole('button', { name: 'End match' }))

    expect(stored().status).toBe('ended')
    expect(inView()).toBe('Scoreboard')
  })

  it('plays again after the end with the same players, and Undo brings the match back', async () => {
    await open()
    await enter('Player 2', 1, '9')
    await press('End match')
    await click(card('End match').getByRole('button', { name: 'End match' }))
    await press('Table')

    expect(part('Match').textContent).toContain('Ended')
    expect(under(0)).toBe('Champion')
    expect(score('Player 2', 1).readOnly).toBe(true)
    expect(screen.queryByRole('textbox', { name: 'Add player' })).toBeNull()

    await press('Play again')

    expect(stored().status).toBe('live')
    // An unnamed player takes the number of the place that is now theirs.
    expect(rows()).toEqual(['–No rank Player 1 0', '–No rank Player 2 0'])
    expect(message()!.textContent).toContain('New match with the same players.')
    await click(inMessage('Undo'))
    expect(stored().status).toBe('ended')
  })

  it('offers Reopen for a score of an ended match that is pressed', async () => {
    await open()
    await enter('Player 2', 1, '9')
    await press('End match')
    await click(card('End match').getByRole('button', { name: 'End match' }))
    await press('Table')

    await click(score('Player 1', 1))

    expect(message()!.textContent).toContain('The match has ended. Reopen it to change a score.')
    await click(inMessage('Reopen'))
    expect(stored().status).toBe('live')
  })
})

describe('the board', () => {
  it('says under each total how far the player is behind', async () => {
    await open()
    expect(under(0)).toBe('')

    await enter('Player 1', 1, '45')
    await enter('Player 2', 1, '30')
    await blur()

    expect([under(0), under(1)]).toEqual(['Leader', '15 behind'])
  })

  it('marks the best score of a settled round', async () => {
    await open()
    const described = (input: HTMLInputElement) =>
      document.getElementById(input.getAttribute('aria-describedby') ?? '')?.textContent
    await enter('Player 1', 1, '45')
    // While a round is being filled, its mark rests.
    expect(described(score('Player 1', 1))).toBeUndefined()

    await enter('Player 2', 1, '30')
    await blur()

    expect(described(score('Player 1', 1))).toBe('Best score of the round')
    expect(described(score('Player 2', 1))).toBeUndefined()
  })

  it('takes a new player from the name typed into its last row', async () => {
    await open()
    const add = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Add player' })

    await type(add(), 'Bimo')
    expect(rows()).toHaveLength(2)
    key('Enter')

    expect(names()).toEqual(['', '', 'Bimo'])
    expect(add().value).toBe('')
    expect(document.activeElement).toBe(add())

    await type(add(), 'Sari')
    key('Escape')
    await blur()
    expect(names()).toEqual(['', '', 'Bimo'])

    await type(add(), 'Sari')
    await blur()
    expect(names()).toEqual(['', '', 'Bimo', 'Sari'])
  })

  it('removes a player at once, says what was lost, and takes it back with Undo', async () => {
    await open()
    await enter('Player 2', 1, '9')
    await enter('Player 2', 2, '1')
    await blur()

    await press('Remove Player 2')

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(names()).toEqual([''])
    expect(message()!.textContent).toContain('Player 2 and 2 scores removed.')
    await click(inMessage('Undo'))
    expect(names()).toEqual(['', ''])
    expect(stored().players[1].scores.slice(0, 2)).toEqual([9, 1])
  })

  it('drops a message once the match has changed again, so that its Undo takes back no other', async () => {
    await open()
    await press('Remove Player 2')
    expect(message()!.textContent).toContain('Player 2 removed.')

    await type(score('Player 1', 1), '3')

    expect(message()?.getAttribute('data-leaving') ?? null).toBe(message() ? 'true' : null)
  })

  it('takes rounds away at once, and says so where scores went with them', async () => {
    await open()
    await enter('Player 1', 10, '4')
    await blur()

    const match = await openCard('Match')
    await click(match.getByRole('button', { name: 'Fewer rounds' }))

    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(stored().roundCount).toBe(9)
    expect(message()!.textContent).toContain('Round 10 and 1 score removed.')
    await click(inMessage('Undo'))
    expect(stored().roundCount).toBe(10)
    expect(stored().players[0].scores[9]).toBe(4)
  })
})

describe('a negative score', () => {
  it('stands as it is typed, and at rest with the minus sign, as its total does', async () => {
    await open()

    await type(score('Player 1', 1), '-5')
    expect(score('Player 1', 1).value).toBe('-5')
    key('Enter')
    await painted()
    await blur()

    expect(score('Player 1', 1).value).toBe('−5')
    expect(rows()).toContain('2 Player 1 −5')
    expect(stored().players[0].scores[0]).toBe(-5)
  })
})

describe('Undo', () => {
  it('has nothing to take back before the first change', async () => {
    await open()

    expect(button('Undo').disabled).toBe(true)
  })

  it('takes a confirmed score back, by its button and by Ctrl or Cmd with Z', async () => {
    await open()
    await enter('Player 1', 1, '12')
    await enter('Player 2', 1, '7')
    await blur()

    await press('Undo')
    expect(score('Player 2', 1).value).toBe('')

    expect(undoKey()).toBe(true)
    expect(score('Player 1', 1).value).toBe('')
    expect(button('Undo').disabled).toBe(true)
  })

  it('leaves Ctrl with Z to a field while a value is being typed into it', async () => {
    await open()
    await enter('Player 1', 1, '12')
    await type(score('Player 2', 1), '7')

    expect(undoKey()).toBe(false)
    expect(score('Player 2', 1).value).toBe('7')

    key('Enter')
    // The score the cursor went on to holds nothing typed.
    expect(undoKey()).toBe(true)
    expect(score('Player 2', 1).value).toBe('')
  })
})

describe('the end of a round', () => {
  const focused = () => document.activeElement?.getAttribute('aria-label')

  it('calls the Scoreboard, and leaves the next round ready to be typed', async () => {
    await open({ callsScoreboard: true })
    await enter('Player 1', 1, '12')
    expect(inView()).toBe('Table')

    await enter('Player 2', 1, '30')
    expect(inView()).toBe('Scoreboard')

    await press('Table')
    expect(focused()).toBe('Player 2, round 2')
  })

  it('does not call for a correction of a round that was complete', async () => {
    await open({ callsScoreboard: true })
    await enter('Player 1', 1, '12')
    await enter('Player 2', 1, '30')
    await press('Table')

    await enter('Player 1', 1, '15')

    expect(inView()).toBe('Table')
  })

  it('leaves the Table where the setting is off, and the setting is remembered', async () => {
    await open({ callsScoreboard: true })
    const settings = await openCard('Settings')
    const setting = () =>
      settings.getByRole<HTMLInputElement>('switch', { name: 'Show the Scoreboard after each round' })
    expect(setting().checked).toBe(true)
    await click(setting())
    expect(localStorage.getItem('salip.after-round')).toBe('off')

    await enter('Player 1', 1, '12')
    await enter('Player 2', 1, '30')

    expect(inView()).toBe('Table')
    expect(focused()).toBe('Player 2, round 2')
  })
})
