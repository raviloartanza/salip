// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { endMatch } from '@/match/match'
import { createStore } from '@/store/store'
import { memoryStorage } from '@/store/testing'
import { TablePanel } from './table-panel'

afterEach(cleanup)

function open(storage = memoryStorage(), onNewMatch = () => {}) {
  let next = 0
  const store = createStore({ storage, channel: null, newId: () => `id${next++}` })
  render(<TablePanel store={store} onNewMatch={onNewMatch} />)
  return store
}

const score = (player: string, round: number) =>
  screen.getByRole<HTMLInputElement>('textbox', { name: `${player}, round ${round}` })

const focus = (element: HTMLElement) => act(() => element.focus())
const blur = () => act(() => (document.activeElement as HTMLElement).blur())
const enter = (element: HTMLElement, value: string) => {
  focus(element)
  fireEvent.change(element, { target: { value } })
}
const key = (name: string) => fireEvent.keyDown(document.activeElement!, { key: name })
const focused = () => document.activeElement?.getAttribute('aria-label')

/** The rows as they stand: rank, name, total. */
const rows = () =>
  within(screen.getByRole('table'))
    .getAllByRole('row')
    .flatMap((row) => {
      const name = row.querySelector<HTMLInputElement>('[data-name]')
      if (!name) return []
      const rank = row.querySelector('[data-rank]')!.textContent
      const total = row.querySelector('[data-total]')!.textContent
      return [`${rank} ${name.value || name.placeholder} ${total}`]
    })

const UNSETTLED = ['–No rank Player 1 0', '–No rank Player 2 0']

describe('the empty match', () => {
  it('shows two unnamed players, 20 rounds, and no rank', () => {
    open()

    expect(rows()).toEqual(UNSETTLED)
    expect(screen.getAllByRole('textbox', { name: /^Player 1, round/ })).toHaveLength(20)
    expect(score('Player 1', 1).value).toBe('')
  })

  it('names the next step until the first settle', () => {
    open()
    expect(screen.getByText('Name your players, then enter round 1.')).toBeTruthy()
    enter(screen.getByRole('textbox', { name: 'Name of player 1' }), 'Raka')
    enter(screen.getByRole('textbox', { name: 'Name of player 2' }), 'Dina')
    expect(screen.getByText('Enter round 1.')).toBeTruthy()
    enter(screen.getByRole('textbox', { name: 'Name of player 1' }), '')
    enter(screen.getByRole('textbox', { name: 'Name of player 2' }), '')

    enter(score('Player 1', 1), '5')
    blur()

    expect(screen.queryByText(/enter round 1\.$/)).toBeNull()
  })
})

describe('the settle moment', () => {
  it('waits while the cursor stays in the round', () => {
    const store = open()

    enter(score('Player 1', 1), '5')
    enter(score('Player 2', 1), '9')

    expect(rows()).toEqual(UNSETTLED)
    // Saved already, though not shown.
    expect(store.getState().match.players[1].scores[0]).toBe(9)
  })

  it('comes when the cursor moves to another round', () => {
    open()
    enter(score('Player 1', 1), '5')
    enter(score('Player 2', 1), '9')

    focus(score('Player 1', 2))

    expect(rows()).toEqual(['1Leader Player 2 9', '2 Player 1 5'])
    expect(focused()).toBe('Player 1, round 2')
  })

  it.each([
    ['nothing', blur],
    ['a name', () => focus(screen.getByRole('textbox', { name: 'Name of player 1' }))],
  ])('comes when the focus goes to %s', (_, leave) => {
    open()
    enter(score('Player 2', 1), '9')

    leave()

    expect(rows()[0]).toBe('1Leader Player 2 9')
  })

  it('is announced in one sentence, and not again after a rename', () => {
    open()
    enter(score('Player 2', 1), '9')
    blur()
    const said = () => screen.getByTestId('announcement').textContent

    expect(said()).toBe('Player 2 leads with 9. Player 1 0.')

    enter(screen.getByRole('textbox', { name: 'Name of player 2' }), 'Dina')

    expect(said()).toBe('Player 2 leads with 9. Player 1 0.')
  })

  it('keeps one row element for each player while the order changes', () => {
    open()
    const row = score('Player 2', 1).closest('tr')!

    enter(score('Player 2', 1), '9')
    blur()

    expect(row.parentElement!.firstElementChild).toBe(row)
    expect(row.dataset.player).toBe('id1')
  })
})

describe('the keyboard', () => {
  it('goes to the next player with Enter, and settles after the last one', () => {
    open()
    enter(score('Player 1', 1), '5')
    key('Enter')
    expect(focused()).toBe('Player 2, round 1')
    expect(rows()).toEqual(UNSETTLED)

    fireEvent.change(document.activeElement!, { target: { value: '9' } })
    key('Enter')

    expect(rows()).toEqual(['1Leader Player 2 9', '2 Player 1 5'])
    // The first row of the new order.
    expect(focused()).toBe('Player 2, round 2')
  })

  it('leaves the scores with Enter after the last score of all', () => {
    const store = open()
    act(() => store.change((match) => ({ ...match, roundCount: 1, players: match.players.map((p) => ({ ...p, scores: [null] })) })))
    enter(score('Player 2', 1), '9')

    key('Enter')

    expect(document.activeElement).toBe(document.body)
    expect(rows()[0]).toBe('1Leader Player 2 9')
  })

  it('moves between scores with the arrows and stops at the edges', () => {
    open()
    focus(score('Player 1', 1))

    for (const [arrow, name] of [
      ['ArrowUp', 'Player 1, round 1'],
      ['ArrowLeft', 'Player 1, round 1'],
      ['ArrowDown', 'Player 2, round 1'],
      ['ArrowDown', 'Player 2, round 1'],
      ['ArrowRight', 'Player 2, round 2'],
      ['ArrowUp', 'Player 1, round 2'],
      ['ArrowLeft', 'Player 1, round 1'],
    ]) {
      key(arrow)
      expect(focused(), arrow).toBe(name)
    }
  })

  it('puts back the score from before the edit with Escape', () => {
    const store = open()
    enter(score('Player 1', 1), '5')
    blur()
    enter(score('Player 1', 1), '50')

    key('Escape')

    expect(score('Player 1', 1).value).toBe('5')
    expect(store.getState().match.players[0].scores[0]).toBe(5)
  })

  it('reaches the scores by Tab at one of them only', () => {
    open()
    const stops = () =>
      screen
        .getAllByRole('textbox', { name: /, round/ })
        .filter((cell) => cell.tabIndex === 0)
        .map((cell) => cell.getAttribute('aria-label'))
    expect(stops()).toEqual(['Player 1, round 1'])

    enter(score('Player 1', 1), '5')
    blur()
    expect(stops()).toEqual(['Player 1, round 1'])

    focus(score('Player 2', 3))
    blur()
    expect(stops()).toEqual(['Player 2, round 3'])
  })
})

describe('a score that cannot be taken', () => {
  it.each(['100000', '1.5', 'abc'])('keeps the old one and says why: %s', (typed) => {
    const store = open()
    enter(score('Player 1', 1), '5')

    fireEvent.change(score('Player 1', 1), { target: { value: typed } })

    expect(score('Player 1', 1).value).toBe('5')
    expect(score('Player 1', 1).getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByRole('alert').textContent).toContain('whole number from −99,999 to 99,999')
    expect(store.getState().match.players[0].scores[0]).toBe(5)

    fireEvent.change(score('Player 1', 1), { target: { value: '6' } })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('takes a minus sign first', () => {
    const store = open()
    enter(score('Player 1', 1), '-')
    expect(score('Player 1', 1).value).toBe('-')

    fireEvent.change(score('Player 1', 1), { target: { value: '-3' } })

    expect(store.getState().match.players[0].scores[0]).toBe(-3)
  })
})

describe('the score pad', () => {
  const touch = (element: HTMLElement) => {
    fireEvent.pointerDown(element, { pointerType: 'touch' })
    focus(element)
  }
  const pad = () => screen.queryByRole('group', { name: 'Score pad' })
  const tap = (...names: string[]) => {
    for (const name of names) fireEvent.click(within(pad()!).getByRole('button', { name }))
  }

  it('appears for a touch and stays away for a mouse and a keyboard', () => {
    open()
    fireEvent.pointerDown(score('Player 1', 1), { pointerType: 'mouse' })
    focus(score('Player 1', 1))
    expect(pad()).toBeNull()
    expect(score('Player 1', 1).getAttribute('inputmode')).toBe('numeric')
    blur()

    touch(score('Player 1', 1))
    expect(pad()).toBeTruthy()
    expect(score('Player 1', 1).getAttribute('inputmode')).toBe('none')

    key('ArrowDown')
    expect(pad()).toBeNull()
  })

  it('writes into the active score, also a negative one', () => {
    const store = open()
    touch(score('Player 1', 1))

    tap('Change sign', '4', '2', 'Delete', '5')

    expect(score('Player 1', 1).value).toBe('-45')
    expect(store.getState().match.players[0].scores[0]).toBe(-45)
    expect(focused()).toBe('Player 1, round 1')
  })

  it('goes on with Next and leaves the scores with Done', () => {
    open()
    touch(score('Player 1', 1))
    tap('5', 'Next')
    expect(focused()).toBe('Player 2, round 1')
    tap('9', 'Next')
    expect(rows()).toEqual(['1Leader Player 2 9', '2 Player 1 5'])
    expect(focused()).toBe('Player 2, round 2')

    tap('7', 'Done')

    expect(pad()).toBeNull()
    expect(document.activeElement).toBe(document.body)
    expect(rows()).toEqual(['1Leader Player 2 16', '2 Player 1 5'])
  })

  it('refuses a digit past the limit and says why', () => {
    const store = open()
    touch(score('Player 1', 1))

    tap('9', '9', '9', '9', '9', '9')

    expect(score('Player 1', 1).value).toBe('99999')
    expect(screen.getByRole('alert')).toBeTruthy()
    expect(store.getState().match.players[0].scores[0]).toBe(99_999)
  })
})

/** jsdom has the dialog element, but cannot open it as a modal one. */
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true
}
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false
}

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const asked = () => screen.queryByRole('dialog')

describe('rounds', () => {
  const count = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Number of rounds' })
  const typeCount = (value: string) => {
    enter(count(), value)
    blur()
  }

  it('are added by the column and the stepper, and removed by the stepper', () => {
    const store = open()

    click('Add round')
    click('More rounds')
    expect(store.getState().match.roundCount).toBe(22)

    click('Fewer rounds')
    expect(store.getState().match.roundCount).toBe(21)
    expect(asked()).toBeNull()
  })

  it('take a typed number when the field is left, within 1 to 100', () => {
    const store = open()

    enter(count(), '1')
    // Nothing happens while the number is being typed.
    expect(store.getState().match.roundCount).toBe(20)
    fireEvent.change(count(), { target: { value: '12' } })
    key('Enter')
    expect(store.getState().match.roundCount).toBe(12)

    typeCount('500')
    expect(count().value).toBe('100')
    expect(screen.queryByRole('button', { name: 'Add round' })).toBeNull()

    typeCount('many')
    expect(count().value).toBe('100')
  })

  it.each([
    ['19', 'Remove round 20 and 1 score?', 'Remove round 20'],
    ['18', 'Remove rounds 19 to 20 and 1 score?', 'Remove 2 rounds'],
  ])('ask before a score is lost, down to %s', (wanted, sentence, action) => {
    const store = open()
    enter(score('Player 1', 20), '4')
    blur()

    typeCount(wanted)

    expect(asked()!.textContent).toContain(sentence)
    expect(document.activeElement!.textContent).toBe('Keep')
    click('Keep')
    expect(store.getState().match.roundCount).toBe(20)
    expect(count().value).toBe('20')

    typeCount(wanted)
    click(action)
    expect(store.getState().match.roundCount).toBe(Number(wanted))
    expect(rows()).toEqual(UNSETTLED)
  })
})

describe('players', () => {
  const add = () => screen.queryByRole('button', { name: 'Add player' })

  it('are added up to 8', () => {
    open()

    for (let i = 2; i < 8; i++) fireEvent.click(add()!)

    expect(rows()).toHaveLength(8)
    expect(add()).toBeNull()
  })

  it('are removed at once while they have no score, but never the last one', () => {
    open()

    click('Remove Player 1')

    expect(asked()).toBeNull()
    expect(rows()).toEqual(['–No rank Player 1 0'])
    expect(document.activeElement).toBe(add())
    expect(screen.queryByRole('button', { name: /^Remove / })).toBeNull()
  })

  it('are removed after a question when they have scores', () => {
    open()
    enter(score('Player 2', 1), '9')
    enter(score('Player 2', 2), '1')
    blur()

    click('Remove Player 2')
    expect(asked()!.textContent).toContain('Remove Player 2 and 2 scores?')
    click('Keep')
    expect(rows()).toHaveLength(2)

    click('Remove Player 2')
    fireEvent.click(within(asked()!).getByRole('button', { name: 'Remove Player 2' }))
    expect(rows()).toEqual(['–No rank Player 1 0'])
  })

  it('keep the name from before the edit with Escape', () => {
    const store = open()
    const name = screen.getByRole('textbox', { name: 'Name of player 1' })
    enter(name, 'Raka')
    blur()
    enter(name, 'Rak')

    key('Escape')

    expect(store.getState().match.players[0].name).toBe('Raka')
  })
})

describe('a browser that does not save', () => {
  it('is named, and scoring goes on', () => {
    const storage = memoryStorage()
    storage.setItem = () => {
      throw new Error('QuotaExceededError')
    }
    open(storage)

    enter(score('Player 1', 1), '5')
    blur()

    expect(screen.getByRole('alert').textContent).toContain('not saving the match')
    expect(rows()[0]).toBe('1Leader Player 1 5')
  })
})

describe('an ended match', () => {
  const ended = () => {
    const store = open(memoryStorage(), () => (offered += 1))
    enter(score('Player 1', 1), '5')
    blur()
    act(() => store.change(endMatch))
    return store
  }
  let offered = 0

  it('locks the scores, the players, and the rounds', () => {
    ended()

    expect(score('Player 1', 1).readOnly).toBe(true)
    expect(score('Player 1', 2).readOnly).toBe(true)
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Name of player 1' }).readOnly).toBe(true)
    expect(screen.queryByRole('button', { name: 'Add player' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Add round' })).toBeNull()
    expect(screen.queryByRole('textbox', { name: 'Number of rounds' })).toBeNull()
    focus(screen.getByRole('textbox', { name: 'Name of player 1' }))
    expect(screen.queryByRole('button', { name: /^Remove/ })).toBeNull()
  })

  it('shows no score pad to a touch', () => {
    ended()

    fireEvent.pointerDown(score('Player 1', 1), { pointerType: 'touch' })
    focus(score('Player 1', 1))

    expect(screen.queryByRole('group', { name: 'Score pad' })).toBeNull()
    expect(score('Player 1', 1).getAttribute('inputmode')).toBe('none')
  })

  it('says so, and offers a new match', () => {
    offered = 0
    ended()

    expect(screen.getByText('The match has ended. Scores are locked.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'New match' }))

    expect(offered).toBe(1)
  })

  it('offers no new match while it is live', () => {
    open(memoryStorage(), () => {})

    expect(screen.queryByRole('button', { name: 'New match' })).toBeNull()
  })
})
