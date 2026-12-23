// @vitest-environment jsdom
// The number of rounds, which the Match panel sets and the Table's columns follow.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { createStore } from '@/store/store'
import { memoryStorage } from '@/store/testing'
import { MatchPanel } from './match-panel'
import { TablePanel } from './table-panel'

afterEach(cleanup)

function open(storage = memoryStorage()) {
  let next = 0
  const store = createStore({ storage, channel: null, newId: () => `id${next++}` })
  const nothing = () => {}
  render(
    <>
      <TablePanel store={store} />
      <MatchPanel
        store={store}
        shown
        tabbed={false}
        onEnd={nothing}
        onReopen={nothing}
        onNewMatch={nothing}
        onExport={nothing}
        onImport={nothing}
      />
    </>,
  )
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

  it('are added and removed by the stepper', () => {
    const store = open()

    click('More rounds')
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
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'More rounds' }).disabled).toBe(true)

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
