// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { Snapshot } from '@/match/model'
import { Scoreboard } from './scoreboard'
import { snapshotOf } from './testing'

afterEach(cleanup)

const lanes = () => within(screen.getByRole('list', { name: 'Standings' })).getAllByRole('listitem')

/** Each lane as it is read: rank, name, total. */
const drawn = () =>
  lanes().map((lane) =>
    ['[data-rank]', '[data-name]', '[data-total]']
      .map((part) => lane.querySelector(part)!.textContent)
      .join(' '),
  )

const show = (snapshot: Snapshot) => render(<Scoreboard snapshot={snapshot} />)

describe('the Scoreboard', () => {
  it('draws the standings in rank order, with a shared rank for a tie', () => {
    show(snapshotOf({ Raka: [20], Dina: [-5], Bimo: [20] }))

    expect(drawn()).toEqual(['1Leader Raka 20', '1Leader Bimo 20', '3 Dina −5'])
    expect(lanes().map((lane) => lane.hasAttribute('data-wide'))).toEqual([true, true, false])
  })

  it('ranks and highlights nobody before the match holds a score', () => {
    show(snapshotOf({ Raka: [], Dina: [] }))

    expect(drawn()).toEqual(['–No rank Raka 0', '–No rank Dina 0'])
    expect(screen.queryByText('Leader')).toBeNull()
    expect(lanes().some((lane) => lane.hasAttribute('data-wide'))).toBe(false)
  })

  it('names the match, the last round with a score, the win rule, and the status', () => {
    show(snapshotOf({ Raka: [1, 2], Dina: [3] }, { name: 'Friday final', winRule: 'lowest' }))

    expect(screen.getByRole('heading', { name: 'Friday final' })).toBeTruthy()
    expect(screen.getByText('Round 02/20')).toBeTruthy()
    expect(screen.getByText('Lowest wins')).toBeTruthy()
    expect(screen.getByText('Live')).toBeTruthy()
  })

  it('calls the leader of an ended match the champion', () => {
    show(snapshotOf({ Raka: [1], Dina: [3] }, { status: 'ended' }))

    expect(screen.getByText('Final')).toBeTruthy()
    expect(drawn()[0]).toBe('1Champion Dina 3')
  })

  it('says in its header that it is reconnecting, instead of that it is live', () => {
    render(<Scoreboard snapshot={snapshotOf({ Raka: [1], Dina: [3] })} reconnecting />)

    expect(screen.getByText('Reconnecting')).toBeTruthy()
    expect(screen.queryByText('Live')).toBeNull()
  })

  it('offers nothing to edit or press', () => {
    show(snapshotOf({ Raka: [1], Dina: [3] }))

    expect(screen.queryAllByRole('textbox')).toEqual([])
    expect(screen.queryAllByRole('button')).toEqual([])
  })

  it('draws the newest snapshot, and announces a settle once', () => {
    const before = snapshotOf({ Raka: [], Dina: [] })
    const after = snapshotOf({ Raka: [1], Dina: [3] }, {}, before)
    const said = () => screen.getByTestId('board-announcement').textContent
    const view = show(before)
    expect(said()).toBe('')

    view.rerender(<Scoreboard snapshot={after} />)

    expect(drawn()).toEqual(['1Leader Dina 3', '2 Raka 1'])
    expect(said()).toBe('Round 1. Dina leads with 3. Raka 1.')

    view.rerender(<Scoreboard snapshot={{ ...after, name: 'Friday' }} />)
    expect(said()).toBe('Round 1. Dina leads with 3. Raka 1.')
  })
})
