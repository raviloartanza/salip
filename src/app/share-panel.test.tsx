// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { encode } from 'uqr'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ShareState } from '@/share/operator'
import { SharePanel } from './share-panel'

afterEach(cleanup)

function show(state: ShareState) {
  const on = { start: vi.fn(), stop: vi.fn(), copy: vi.fn() }
  render(<SharePanel state={state} onStart={on.start} onStop={on.stop} onCopy={on.copy} />)
  return on
}

const button = (name: string) => screen.getByRole('button', { name })
const press = (name: string) => fireEvent.click(button(name))
const offered = () => screen.queryAllByRole('button').map((found) => found.textContent)

const ID = 'abcdefghjk'
const link = () => `${location.origin}/s/abcde-fghjk`

/** The dark modules of the drawn code, as "x,y". */
const drawn = () =>
  [...screen.getByRole('img').querySelectorAll('path')]
    .flatMap((row) => [...row.getAttribute('d')!.matchAll(/M(\d+) (\d+)/g)])
    .map(([, x, y]) => `${x},${y}`)
    .sort()

describe('the share panel', () => {
  it('offers to start before anything is shared', () => {
    const on = show({ status: 'off' })

    expect(
      screen.getByText('Let others watch the Scoreboard, live, on their own screens.'),
    ).toBeTruthy()
    expect(offered()).toEqual(['Start sharing'])
    press('Start sharing')

    expect(on.start).toHaveBeenCalledOnce()
  })

  it('shows its verb in progress while it starts, and can be given up', () => {
    const on = show({ status: 'starting' })

    expect(button('Starting…').getAttribute('aria-disabled')).toBe('true')
    press('Starting…')
    expect(on.start).not.toHaveBeenCalled()
    press('Cancel')

    expect(on.stop).toHaveBeenCalledOnce()
  })

  it.each([
    [
      'full',
      'Sharing is full right now. Your match keeps going here; try again in a few minutes.',
    ],
    [
      'rate',
      'Too many shares from this connection. Your match keeps going here; try again in an hour.',
    ],
  ] as const)('says in plain words why it is refused: %s', (reason, sentence) => {
    const on = show({ status: 'refused', reason })

    expect(screen.getByRole('alert').textContent).toBe(sentence)
    press('Start sharing')

    expect(on.start).toHaveBeenCalledOnce()
  })

  it('shows the link as a QR code and as text while it is live', () => {
    const on = show({ status: 'live', id: ID })
    const { data, size } = encode(link(), { ecc: 'M', border: 4 })
    const dark = data.flatMap((row, y) => row.flatMap((on, x) => (on ? [`${x},${y}`] : [])))

    expect(screen.getByRole('img', { name: 'QR code of the scoreboard link' })).toBeTruthy()
    expect(drawn()).toEqual(dark.sort())
    expect(screen.getByRole('img').getAttribute('viewBox')).toBe(`0 0 ${size} ${size}`)
    expect(screen.getByTestId('share-link').textContent).toBe(`${location.host}/s/abcde-fghjk`)
    expect(screen.getByText('Live')).toBeTruthy()
    expect(screen.getByText('Anyone with this link can watch. Only you can edit.')).toBeTruthy()
    expect(screen.getByText('Stopping ends this link for good.')).toBeTruthy()

    press('Copy link')
    expect(on.copy).toHaveBeenCalledExactlyOnceWith(link())
    press('Stop sharing')
    expect(on.stop).toHaveBeenCalledOnce()
  })

  it('draws the code row by row, each row in its own turn', () => {
    show({ status: 'live', id: ID })

    const rows = [...screen.getByRole('img').querySelectorAll<SVGPathElement>('path')]
    const turns = rows.map((row) => Number(row.style.getPropertyValue('--r')))

    expect(rows.length).toBeGreaterThan(20)
    expect(turns).toEqual([...turns].sort((a, b) => a - b))
    expect(new Set(turns).size).toBe(turns.length)
  })

  it('leaves the quiet zone of four modules that a scanner needs', () => {
    show({ status: 'live', id: ID })
    const size = Number(screen.getByRole('img').getAttribute('viewBox')!.split(' ')[2])
    const places = drawn().flatMap((module) => module.split(',').map(Number))

    expect(Math.min(...places)).toBe(4)
    expect(Math.max(...places)).toBe(size - 5)
  })

  it('keeps the link in view while it is reconnecting, and says so', () => {
    show({ status: 'reconnecting', id: ID })

    expect(screen.getByText('Reconnecting')).toBeTruthy()
    expect(screen.queryByText('Live')).toBeNull()
    expect(screen.getByRole('img')).toBeTruthy()
    expect(offered()).toEqual(['Copy link', 'Stop sharing'])
  })

  it('offers no new share until the server has heard of a stop', () => {
    show({ status: 'stopping' })

    expect(
      screen.getByText('Stopping. The link dies as soon as this device reaches the server again.'),
    ).toBeTruthy()
    expect(screen.queryByRole('img')).toBeNull()
    expect(offered()).toEqual([])
  })
})
