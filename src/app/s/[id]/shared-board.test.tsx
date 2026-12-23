// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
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

const standings = snapshotOf({ Raka: [1], Dina: [3] })

const open = (id = 'abcdefghjk') => render(<SharedBoard id={id} />)
const tell = (event: string, data = '') => act(() => streams.send(event, data))
const arrive = (snapshot = standings) => tell('snapshot', JSON.stringify(snapshot))

const buttons = () =>
  screen
    .queryAllByRole('button')
    .map((button) => button.getAttribute('aria-label') ?? button.textContent)
const columns = () =>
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

  it('shows the Scoreboard, and keeps the title of the page', () => {
    open()

    arrive()

    expect(columns()).toHaveLength(2)
    expect(document.title).toBe('Scoreboard | Salip')
    expect(announced()).toBe('')
  })

  it('keeps the last standings while it is reconnecting, and holds the word in its block', () => {
    open()
    arrive()

    act(() => streams.drop())

    expect(columns()).toHaveLength(2)
    expect(document.querySelector('.dock')!.textContent).toBe('Reconnecting')
    expect(announced()).toBe('Reconnecting.')
    act(() => vi.advanceTimersByTime(10_000))
    // It stays open for as long as the connection is down.
    expect(document.querySelector('[data-rest]')).toBeNull()

    arrive()

    expect(document.querySelector('.dock')!.textContent).toBe('')
    expect(announced()).toBe('')
    act(() => vi.advanceTimersByTime(3000))
    expect(document.querySelector('[data-rest]')).not.toBeNull()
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

    expect(buttons()).toEqual(['Switch to dark', 'Fullscreen'])
    for (const role of ['textbox', 'link']) {
      expect(screen.queryAllByRole(role)).toEqual([])
    }
    tell('ended')
    expect(buttons()).toEqual([])
    expect(screen.queryAllByRole('link')).toEqual([])
  })

  it('changes between light and dark with one button', () => {
    open()
    arrive()

    fireEvent.click(screen.getByRole('button', { name: 'Switch to dark' }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    fireEvent.click(screen.getByRole('button', { name: 'Switch to light' }))

    expect(document.documentElement.dataset.theme).toBe('light')
    expect(localStorage.getItem('salip.theme')).toBe('light')
    delete document.documentElement.dataset.theme
  })

  it('takes a theme mode that another tab chooses, also with no standings', () => {
    open()

    act(
      () => void window.dispatchEvent(new StorageEvent('storage', { key: 'salip.theme', newValue: 'dark' })),
    )

    expect(document.documentElement.dataset.theme).toBe('dark')
    delete document.documentElement.dataset.theme
  })

  it('fills the screen and leaves it with one button', () => {
    open()
    arrive()

    // jsdom has no Fullscreen API: the clean view.
    fireEvent.click(screen.getByRole('button', { name: 'Fullscreen' }))

    expect(buttons()).toEqual(['Switch to dark', 'Exit fullscreen'])
    expect(columns()).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Exit fullscreen' }))
    expect(buttons()).toEqual(['Switch to dark', 'Fullscreen'])
  })

  it('keeps the way out of the full screen when the sharing ends', () => {
    open()
    arrive()
    fireEvent.click(screen.getByRole('button', { name: 'Fullscreen' }))

    tell('ended')

    expect(buttons()).toEqual(['Exit fullscreen'])
  })

  describe('opened from the home screen, where the browser has no button back', () => {
    beforeEach(() => {
      Object.defineProperty(navigator, 'standalone', { configurable: true, value: true })
    })
    afterEach(() => {
      delete (navigator as { standalone?: boolean }).standalone
    })

    const back = () => screen.getByRole('link', { name: 'Back to Salip' }).getAttribute('href')

    it('offers the way back beside the standings', () => {
      open()
      arrive()

      expect(back()).toBe('/')
    })

    it.each(['ended', 'unknown', 'full'])('offers it when the link says "%s"', (event) => {
      open()
      expect(back()).toBe('/')

      tell(event)

      expect(back()).toBe('/')
    })
  })

  it('turns the logo by half a turn at every press of the block, and only there', () => {
    open()
    arrive()
    const turns = () =>
      document.querySelector<HTMLElement>('.dock-logo')!.style.getPropertyValue('--turns')
    expect(turns()).toBe('0')

    fireEvent.click(screen.getByRole('button', { name: 'Switch to dark' }))
    expect(turns()).toBe('1')
    fireEvent.click(screen.getByRole('button', { name: 'Fullscreen' }))
    expect(turns()).toBe('2')

    fireEvent.click(columns()[0])
    fireEvent.click(document.querySelector('.dock-block')!)
    expect(turns()).toBe('2')
    delete document.documentElement.dataset.theme
  })

  describe('the heading of a state without standings', () => {
    const leaving = () => document.querySelector('.notice-leaving')
    /** What the stylesheet plays is over. React knows the event by this name in jsdom. */
    const rolled = () =>
      fireEvent(leaving()!, new Event('webkitAnimationEnd', { bubbles: true }))

    it('rolls from one state to the next, and is read as the new one alone', () => {
      open()
      expect(leaving()).toBeNull()

      tell('full')

      expect(heading('Sharing is full')).toBeTruthy()
      expect(leaving()!.textContent).toBe('Connecting')
      expect(leaving()!.getAttribute('aria-hidden')).toBe('true')
      rolled()
      expect(leaving()).toBeNull()
      expect(heading('Sharing is full')).toBeTruthy()
    })

    it('rolls in where it takes the standings’ place', () => {
      open()
      arrive()

      tell('ended')

      expect(heading('Sharing ended').firstElementChild!.className).toBe('notice-arriving')
      expect(leaving()).toBeNull()
    })

    it('stands still on the page as it arrives', () => {
      open()

      expect(heading('Connecting').firstElementChild!.className).toBe('')
    })
  })

  it('lets the stream go when the page is left', () => {
    const view = open()

    view.unmount()

    expect(streams.last().closed).toBe(true)
  })
})
