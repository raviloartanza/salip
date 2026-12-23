// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Bar } from './bar'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const bar = (leaves: boolean) => (
  <Bar leaves={leaves}>
    <button type="button">Table</button>
  </Bar>
)
const away = () => screen.getByRole('button').closest('[data-away]') !== null
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms))

describe('a bar that leaves', () => {
  it('is gone after 3 seconds in which nothing happens', () => {
    render(bar(true))

    wait(2999)
    expect(away()).toBe(false)
    wait(1)
    expect(away()).toBe(true)
  })

  it.each([
    ['a touch', () => fireEvent.pointerDown(document.body)],
    ['a key', () => fireEvent.keyDown(document.body, { key: 'Tab' })],
    ['a movement of the pointer', () => fireEvent.pointerMove(document.body)],
  ])('comes back at %s, for 3 seconds', (_, sign) => {
    render(bar(true))
    wait(5000)

    act(() => void sign())
    expect(away()).toBe(false)
    wait(3000)
    expect(away()).toBe(true)
  })

  it('counts again from the last sign', () => {
    render(bar(true))

    wait(2000)
    act(() => void fireEvent.pointerMove(document.body))
    wait(2000)

    expect(away()).toBe(false)
  })
})

describe('a bar that stays', () => {
  it('never goes', () => {
    render(bar(false))

    wait(60_000)

    expect(away()).toBe(false)
  })

  it('is there at once when it starts to stay, and gone again when it may leave', () => {
    const view = render(bar(true))
    wait(3000)

    view.rerender(bar(false))
    expect(away()).toBe(false)
    view.rerender(bar(true))
    expect(away()).toBe(true)
  })
})
