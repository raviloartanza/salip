// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { snapshotOf } from '@/scoreboard/testing'
import { fakeStreams } from '@/share/testing'
import { SharedBoard } from './shared-board'

let streams: ReturnType<typeof fakeStreams>

beforeEach(() => {
  vi.useFakeTimers()
  streams = fakeStreams()
  vi.stubGlobal('EventSource', streams.EventSource)
  document.title = 'Scoreboard | Salip'
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const standings = snapshotOf({ Raka: [1], Dina: [3] }, { name: 'Friday final' })

const open = (id = 'abcdefghjk') => render(<SharedBoard id={id} />)
const tell = (event: string, data = '') => act(() => streams.send(event, data))
const arrive = (snapshot = standings) => tell('snapshot', JSON.stringify(snapshot))

const lanes = () =>
  within(screen.getByRole('list', { name: 'Standings' })).getAllByRole('listitem')
const announced = () => screen.getByTestId('connection').textContent
const heading = (name: string) => screen.getByRole('heading', { level: 2, name })

describe('the shared Scoreboard', () => {
  it('watches the link as it was typed', () => {
    open('ABCDE-FGHJK')

    expect(streams.last().url).toBe('/api/shares/abcdefghjk')
  })

  it('says that it is connecting until the standings arrive', () => {
    open()

    expect(screen.getByRole('heading', { level: 1, name: 'Shared Scoreboard' })).toBeTruthy()
    expect(heading('Connecting')).toBeTruthy()
    expect(screen.getByText('Getting the standings.')).toBeTruthy()
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('shows the Scoreboard, and the match name in the title of the page', () => {
    open()

    arrive()

    expect(lanes()).toHaveLength(2)
    expect(heading('Friday final')).toBeTruthy()
    expect(screen.getByText('Live')).toBeTruthy()
    expect(document.title).toBe('Friday final | Salip')
    expect(announced()).toBe('')

    arrive({ ...standings, name: 'Saturday' })
    expect(document.title).toBe('Saturday | Salip')
  })

  it('keeps the last standings while it is reconnecting, and says so in the header', () => {
    open()
    arrive()

    act(() => streams.drop())

    expect(lanes()).toHaveLength(2)
    expect(document.querySelector('.board-head')!.textContent).toContain('Reconnecting')
    expect(screen.queryByText('Live')).toBeNull()
    expect(announced()).toBe('Reconnecting.')

    act(() => vi.advanceTimersByTime(1000))
    arrive()

    expect(screen.getByText('Live')).toBeTruthy()
    expect(announced()).toBe('')
  })

  it.each([
    ['ended', 'Sharing ended', 'Ask the scorekeeper for a new link.'],
    [
      'unknown',
      'Not live',
      'This link shows no Scoreboard. Ask the scorekeeper for a new link.',
    ],
    ['full', 'Sharing is full', 'Try again in a few minutes.'],
  ])('says in plain words what "%s" means', (event, title, sentence) => {
    open()

    tell(event)

    expect(heading(title)).toBeTruthy()
    expect(screen.getByText(sentence)).toBeTruthy()
    expect(announced()).toBe(`${title}. ${sentence}`)
  })

  it('takes the standings away when the sharing ends', () => {
    open()
    arrive()

    tell('ended')

    expect(heading('Sharing ended')).toBeTruthy()
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('offers no way to edit, and none into the application', () => {
    open()
    arrive()

    for (const role of ['button', 'textbox', 'link']) {
      expect(screen.queryAllByRole(role)).toEqual([])
    }
    tell('ended')
    expect(screen.queryAllByRole('link')).toEqual([])
  })

  it('lets the stream go when the page is left', () => {
    const view = open()

    view.unmount()

    expect(streams.last().closed).toBe(true)
  })
})
