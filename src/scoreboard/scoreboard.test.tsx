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
    const after = snapshotOf({ Raka: [1], Dina: [3] })
    const said = () => screen.getByTestId('board-announcement').textContent
    const view = show(before)
    expect(said()).toBe('')

    view.rerender(<Scoreboard snapshot={after} />)

    expect(drawn()).toEqual(['1Leader Dina 3', '2 Raka 1'])
    expect(said()).toBe('Dina leads with 3. Raka 1.')

    view.rerender(<Scoreboard snapshot={snapshotOf({ Raka: [1], Dina: [3] })} />)
    expect(said()).toBe('Dina leads with 3. Raka 1.')
  })
})

describe('an ended match', () => {
  const rows = { Raka: [130], Dina: [145], Bimo: [98] }
  const champions = (name = 'Champion') =>
    within(screen.getByRole('list', { name }))
      .getAllByRole('listitem')
      .map((band) => band.textContent)
  const final = () =>
    within(screen.getByRole('list', { name: 'Final standings' }))
      .getAllByRole('listitem')
      .map((row) => [...row.children].map((part) => part.textContent).join(' '))
  const said = () => screen.getByTestId('board-announcement').textContent

  it('is drawn as its last picture, with the champion and the full standings', () => {
    show(snapshotOf(rows, { status: 'ended' }))

    expect(champions()).toEqual(['ChampionDina145'])
    expect(final()).toEqual(['1 Dina 145', '2 Raka 130', '3 Bimo 98'])
    expect(screen.queryByRole('list', { name: 'Standings' })).toBeNull()
    // It was not seen to end, so nothing is announced.
    expect(said()).toBe('')
  })

  it('shows every joint champion', () => {
    show(snapshotOf({ Raka: [145], Dina: [145], Bimo: [98] }, { status: 'ended' }))

    expect(champions('Champions')).toEqual(['ChampionRaka145', 'ChampionDina145'])
    expect(final()).toEqual(['1 Raka 145', '1 Dina 145', '3 Bimo 98'])
  })

  it('shows all 8 players', () => {
    const eight = Object.fromEntries(
      Array.from({ length: 8 }, (_, i) => [`Team ${i + 1}`, [80 - i * 10]]),
    )
    show(snapshotOf(eight, { status: 'ended' }))

    expect(final()).toHaveLength(8)
    expect(final().at(-1)).toBe('8 Team 8 10')
  })

  it('is announced once when the view sees the match end', () => {
    const live = snapshotOf(rows)
    const ended = snapshotOf(rows, { status: 'ended' })
    const view = show(live)

    view.rerender(<Scoreboard snapshot={ended} />)

    expect(said()).toBe('Final. Dina wins with 145. Raka 130. Bimo 98.')
    view.rerender(<Scoreboard snapshot={snapshotOf(rows, { status: 'ended' })} />)
    expect(said()).toBe('Final. Dina wins with 145. Raka 130. Bimo 98.')
  })

  it('goes back to the lanes when it is reopened, and says the end again the next time', () => {
    const live = snapshotOf(rows)
    const ended = snapshotOf(rows, { status: 'ended' })
    const view = show(live)
    view.rerender(<Scoreboard snapshot={ended} />)

    view.rerender(<Scoreboard snapshot={snapshotOf(rows)} />)

    expect(drawn()).toEqual(['1Leader Dina 145', '2 Raka 130', '3 Bimo 98'])
    expect(screen.queryByRole('list', { name: 'Champion' })).toBeNull()
    expect(said()).toBe('')

    view.rerender(<Scoreboard snapshot={ended} />)
    expect(said()).toBe('Final. Dina wins with 145. Raka 130. Bimo 98.')
  })

  it('makes its offer only while the match is ended', () => {
    const live = snapshotOf(rows)
    const offer = <button type="button">New match</button>
    const view = render(<Scoreboard snapshot={live} offer={offer} />)
    expect(screen.queryByRole('button')).toBeNull()

    view.rerender(<Scoreboard snapshot={snapshotOf(rows, { status: 'ended' })} offer={offer} />)

    expect(screen.getByRole('button', { name: 'New match' })).toBeTruthy()
  })
})
