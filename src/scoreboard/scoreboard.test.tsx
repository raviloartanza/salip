// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { Snapshot } from '@/match/model'
import { createMemory } from './memory'
import { Scoreboard } from './scoreboard'
import { snapshotOf } from './testing'

afterEach(cleanup)

const columns = () =>
  within(screen.getByRole('list', { name: 'Standings' })).getAllByRole('listitem')

/** Each column as it is read: rank, name, total. */
const read = (items: HTMLElement[]) =>
  items.map((column) =>
    ['[data-rank]', '[data-name]', '[data-total]']
      .map((part) => column.querySelector(part)!.textContent)
      .join(' '),
  )
const drawn = () => read(columns())

/** Which columns are in the accent, and which of them are wider than the rest. */
const marked = () => columns().map((column) => column.hasAttribute('data-lead'))
const wide = () => columns().map((column) => column.hasAttribute('data-wide'))

const show = (snapshot: Snapshot) => render(<Scoreboard snapshot={snapshot} />)
const said = () => screen.getByTestId('board-announcement').textContent
/** The end is said a frame after the view has it. */
const frame = () => act(() => new Promise<void>((done) => requestAnimationFrame(() => done())))

describe('the Scoreboard', () => {
  it('draws one column per player in rank order, with a shared rank for a tie', () => {
    show(snapshotOf({ Raka: [20], Dina: [-5], Bimo: [20] }))

    expect(drawn()).toEqual(['1Leader Raka 20', '1Leader Bimo 20', '3 Dina −5'])
    expect(marked()).toEqual([true, true, false])
    expect(wide()).toEqual([true, true, false])
  })

  it('ranks and highlights nobody before the match holds a score', () => {
    show(snapshotOf({ Raka: [], Dina: [] }))

    expect(drawn()).toEqual(['No rank Raka 0', 'No rank Dina 0'])
    expect(screen.queryByText('Leader')).toBeNull()
    expect(marked()).toEqual([false, false])
    expect(wide()).toEqual([false, false])
  })

  it.each([
    ['everybody is level', { Raka: [7], Dina: [7], Bimo: [7] }],
    ['there is one player', { Raka: [7] }],
  ])('gives everyone the accent and the same width when %s', (_, rows) => {
    show(snapshotOf(rows))

    expect(marked().every(Boolean)).toBe(true)
    expect(wide().some(Boolean)).toBe(false)
  })

  it('shows the standings and nothing else', () => {
    show(snapshotOf({ Raka: [1], Dina: [3] }))

    expect(screen.queryAllByRole('heading')).toEqual([])
    expect(screen.getByRole('main', { name: 'Scoreboard' }).textContent).toBe(
      '1LeaderDina32Raka1',
    )
    expect(screen.queryAllByRole('textbox')).toEqual([])
    expect(screen.queryAllByRole('button')).toEqual([])
  })

  it('draws the newest snapshot, and announces a settle once', () => {
    const view = show(snapshotOf({ Raka: [], Dina: [] }))
    expect(said()).toBe('')

    view.rerender(<Scoreboard snapshot={snapshotOf({ Raka: [1], Dina: [3] })} />)

    expect(drawn()).toEqual(['1Leader Dina 3', '2 Raka 1'])
    expect(said()).toBe('Dina leads with 3. Raka 1.')

    view.rerender(<Scoreboard snapshot={snapshotOf({ Raka: [1], Dina: [3] })} />)
    expect(said()).toBe('Dina leads with 3. Raka 1.')
  })

  // The operator's page draws a first visit until it has the match: that is no settle.
  it('says nothing when another memory comes with another snapshot', () => {
    const view = show(snapshotOf({ Raka: [], Dina: [] }))

    view.rerender(
      <Scoreboard snapshot={snapshotOf({ Raka: [1], Dina: [3] })} memory={createMemory()} />,
    )

    expect(said()).toBe('')
  })
})

describe('an ended match', () => {
  const rows = { Raka: [130], Dina: [145], Bimo: [98] }
  const champions = (name = 'Champion') =>
    read(within(screen.getByRole('list', { name })).getAllByRole('listitem'))
  const final = () =>
    within(screen.getByRole('list', { name: 'Final standings' }))
      .getAllByRole('listitem')
      .map((row) => [...row.children].map((part) => part.textContent).join(' '))

  it('is drawn as its last picture: the champion over the full standings', () => {
    show(snapshotOf(rows, { status: 'ended' }))

    expect(champions()).toEqual(['1Champion Dina 145'])
    expect(final()).toEqual(['1 Dina 145', '2 Raka 130', '3 Bimo 98'])
    expect(screen.queryByRole('list', { name: 'Standings' })).toBeNull()
    // It was not seen to end, so nothing is announced.
    expect(said()).toBe('')
  })

  it('shows every joint champion', () => {
    show(snapshotOf({ Raka: [145], Dina: [145], Bimo: [98] }, { status: 'ended' }))

    expect(champions('Champions')).toEqual(['1Champion Raka 145', '1Champion Dina 145'])
    expect(final()).toEqual(['1 Raka 145', '1 Dina 145', '3 Bimo 98'])
  })

  it('is announced once when the view sees the match end', async () => {
    const view = show(snapshotOf(rows))

    view.rerender(<Scoreboard snapshot={snapshotOf(rows, { status: 'ended' })} />)
    await frame()

    expect(said()).toBe('Final. Dina wins with 145. Raka 130. Bimo 98.')
    view.rerender(<Scoreboard snapshot={snapshotOf(rows, { status: 'ended' })} />)
    await frame()
    expect(said()).toBe('Final. Dina wins with 145. Raka 130. Bimo 98.')
  })

  it('is announced by a view that was away when the match ended', async () => {
    const memory = createMemory()
    memory.set(snapshotOf(rows))

    render(<Scoreboard snapshot={snapshotOf(rows, { status: 'ended' })} memory={memory} />)
    // The region is there, empty, before it is filled: a screen reader says what changes.
    expect(said()).toBe('')
    await frame()

    expect(said()).toBe('Final. Dina wins with 145. Raka 130. Bimo 98.')
  })

  it('goes back to the columns when it is reopened, and says the end again the next time', async () => {
    const view = show(snapshotOf(rows))
    view.rerender(<Scoreboard snapshot={snapshotOf(rows, { status: 'ended' })} />)
    await frame()

    view.rerender(<Scoreboard snapshot={snapshotOf(rows)} />)

    expect(drawn()).toEqual(['1Leader Dina 145', '2 Raka 130', '3 Bimo 98'])
    expect(screen.queryByRole('list', { name: 'Champion' })).toBeNull()
    expect(said()).toBe('')

    view.rerender(<Scoreboard snapshot={snapshotOf(rows, { status: 'ended' })} />)
    await frame()
    expect(said()).toBe('Final. Dina wins with 145. Raka 130. Bimo 98.')
  })
})
