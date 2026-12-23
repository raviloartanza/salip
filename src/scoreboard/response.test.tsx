// @vitest-environment jsdom
// Which column answers, for how long, and what is left of it. jsdom lays nothing out: how far the
// columns move is for the end-to-end tests to see.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Scoreboard } from './scoreboard'
import { snapshotOf } from './testing'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const before = snapshotOf({ Raka: [20], Dina: [10], Bimo: [5] })
const after = snapshotOf({ Raka: [20], Dina: [30], Bimo: [5] })

const columns = () =>
  within(screen.getByRole('list', { name: 'Standings' })).getAllByRole('listitem')
const held = () => columns().filter((column) => column.hasAttribute('data-held'))
const names = () => held().map((column) => column.querySelector('[data-name]')!.textContent)
const styled = () =>
  columns().filter((column) =>
    ['--shift', '--grow', '--give'].some((name) => column.style.getPropertyValue(name)),
  )

/** The first view over with, after which the columns answer. */
async function board(snapshot = before) {
  const view = render(<Scoreboard snapshot={snapshot} />)
  // It is over a frame after it is on the screen, as nothing plays here.
  await act(() => vi.advanceTimersByTimeAsync(50))
  return view
}

const pointer = (type: string, target: Element, pointerType: 'mouse' | 'touch', to?: Element) =>
  act(() => {
    const event = new Event(type, { bubbles: true })
    Object.assign(event, { pointerType, relatedTarget: to ?? null })
    fireEvent(target, event)
  })

describe('the column under the pointer or the finger', () => {
  it('is held while the pointer is on it, and let go as it leaves the columns', async () => {
    await board()

    pointer('pointerover', columns()[1], 'mouse')
    expect(names()).toEqual(['Dina'])

    pointer('pointerover', columns()[2], 'mouse')
    expect(names()).toEqual(['Bimo'])

    pointer('pointerout', columns()[2], 'mouse', document.body)
    expect(held()).toEqual([])
    act(() => void vi.runAllTimers())
    expect(styled()).toEqual([])
  })

  it('returns by itself 1.5 seconds after the finger has gone', async () => {
    await board()

    pointer('pointerdown', columns()[2], 'touch')
    act(() => void vi.advanceTimersByTime(5000))
    expect(names()).toEqual(['Bimo'])

    pointer('pointerup', columns()[2], 'touch')
    act(() => void vi.advanceTimersByTime(1400))
    expect(names()).toEqual(['Bimo'])
    act(() => void vi.advanceTimersByTime(200))
    expect(held()).toEqual([])
  })

  it('is plain again as soon as scores settle', async () => {
    const view = await board()
    pointer('pointerover', columns()[1], 'mouse')

    view.rerender(<Scoreboard snapshot={after} />)

    expect(held()).toEqual([])
    expect(styled()).toEqual([])
  })

  it('does not answer in a match that has ended', async () => {
    await board(snapshotOf({ Raka: [20], Dina: [10] }, { status: 'ended' }))

    pointer('pointerover', screen.getAllByRole('listitem')[1], 'mouse')

    expect(document.querySelector('[data-held]')).toBeNull()
  })
})
