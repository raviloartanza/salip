// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Dock, DRAWN_TOGETHER } from './dock'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const dock = (rests: boolean) => (
  <Dock rests={rests} beside={<button type="button">Fullscreen</button>}>
    <button type="button">Table</button>
  </Dock>
)
const block = () => screen.getByRole('button', { name: 'Table' }).closest('.dock')!
const together = () => block().hasAttribute('data-rest')
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms))
const mouse = () => fireEvent.pointerMove(document.body, { pointerType: 'mouse' })

describe('a dock that may draw together', () => {
  it('does so after 3 seconds without a key or a movement of the pointer, and says so', () => {
    const heard = vi.fn()
    window.addEventListener(DRAWN_TOGETHER, heard)
    render(dock(true))

    wait(2999)
    expect(together()).toBe(false)
    wait(1)

    expect(together()).toBe(true)
    expect(heard).toHaveBeenCalledOnce()
    window.removeEventListener(DRAWN_TOGETHER, heard)
  })

  it.each([
    ['a movement of the mouse', mouse],
    ['a key', () => fireEvent.keyDown(document.body, { key: 'Tab' })],
    ['the focus', () => fireEvent.focusIn(screen.getByRole('button', { name: 'Table' }))],
    ['a touch of what is left of it', () => fireEvent.pointerDown(block().firstElementChild!)],
  ])('opens again at %s, for 3 seconds', (_, sign) => {
    render(dock(true))
    wait(5000)

    act(() => void sign())
    expect(together()).toBe(false)
    wait(3000)
    expect(together()).toBe(true)
  })

  // The Scoreboard answers no finger: only the block itself does.
  it.each([
    ['a touch elsewhere', () => fireEvent.pointerDown(document.body, { pointerType: 'touch' })],
    ['a finger that moves', () => fireEvent.pointerMove(document.body, { pointerType: 'touch' })],
  ])('stays drawn together at %s', (_, sign) => {
    render(dock(true))
    wait(3000)

    act(() => void sign())

    expect(together()).toBe(true)
  })

  it('counts again from the last sign', () => {
    render(dock(true))

    wait(2000)
    act(() => void mouse())
    wait(2000)

    expect(together()).toBe(false)
  })
})

describe('a dock that may not', () => {
  it('never draws together', () => {
    render(dock(false))

    wait(60_000)

    expect(together()).toBe(false)
  })

  it('is open at once when it may no longer', () => {
    const view = render(dock(true))
    wait(3000)

    view.rerender(dock(false))

    expect(together()).toBe(false)
  })
})
