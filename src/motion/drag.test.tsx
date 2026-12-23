// @vitest-environment jsdom
// A drag along a level track: when it is one, what it tells, and what is left of the press.
import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { type Drag, fallTo, useDrag } from './drag'

afterEach(cleanup)

describe('what is let go', () => {
  // Places are whole numbers; speeds are in px per ms, to the right.
  it.each([
    [0.4, 0, 1, 0],
    [0.6, 0, 1, 1],
    [0.2, 0.8, 1, 1],
    [0.8, -0.8, 1, 0],
    [1, 0.8, 1, 1],
    [0, -0.8, 1, 0],
    [1.2, 0.8, 2, 2],
    [1.8, -0.8, 2, 1],
    [1.4, 0.1, 2, 1],
  ])('falls from %s, at %s, within %s', (at, speed, last, to) => {
    expect(fallTo(at, speed, last)).toBe(to)
  })
})

function track(may?: () => boolean) {
  const told = { start: vi.fn(), move: vi.fn(), end: vi.fn(), may }
  const press = vi.fn()
  function Track({ drag }: { drag: Drag }) {
    return (
      <div {...useDrag(drag)}>
        <button type="button" onClick={press}>
          Table
        </button>
      </div>
    )
  }
  render(<Track drag={told} />)
  const button = screen.getByRole('button')
  type Kind = 'pointerDown' | 'pointerMove' | 'pointerUp' | 'pointerCancel'
  const at = (type: Kind, x: number, time = 0, y = 0) => {
    const pointer = { clientX: x, clientY: y, pointerId: 1, button: 0, isPrimary: true }
    const event = createEvent[type](button, pointer)
    // React takes a time of 0 for none.
    Object.defineProperty(event, 'timeStamp', { value: 1 + time })
    fireEvent(button, event)
  }
  return { ...told, press, button, at }
}

describe('a drag', () => {
  it('leaves a press that hardly moves a press', () => {
    const { at, start, end, press, button } = track()

    at('pointerDown', 100)
    at('pointerMove', 104)
    at('pointerUp', 104)
    fireEvent.click(button)

    expect(start).not.toHaveBeenCalled()
    expect(end).not.toHaveBeenCalled()
    expect(press).toHaveBeenCalledOnce()
  })

  it('begins once the pointer has gone sideways, and follows it', () => {
    const { at, start, move } = track()

    at('pointerDown', 100)
    at('pointerMove', 110)
    at('pointerMove', 160)

    expect(start).toHaveBeenCalledOnce()
    expect(move.mock.calls).toEqual([[10], [60]])
  })

  it('is not one that goes up or down', () => {
    const { at, start } = track()

    at('pointerDown', 100)
    at('pointerMove', 108, 0, 40)
    at('pointerMove', 160, 0, 80)

    expect(start).not.toHaveBeenCalled()
  })

  it('tells how far it came and how fast it was going as it is let go', () => {
    const { at, end } = track()

    at('pointerDown', 100, 0)
    at('pointerMove', 120, 500)
    at('pointerMove', 130, 1000)
    at('pointerMove', 170, 1040)
    at('pointerUp', 170, 1040)

    expect(end).toHaveBeenCalledExactlyOnceWith(70, 1)
  })

  it('was not going anywhere where the pointer rested before it was let go', () => {
    const { at, end } = track()

    at('pointerDown', 100, 0)
    at('pointerMove', 160, 40)
    at('pointerUp', 160, 600)

    expect(end).toHaveBeenCalledExactlyOnceWith(60, 0)
  })

  it('takes the press that would follow, and only that one', () => {
    const { at, press, button } = track()

    at('pointerDown', 100)
    at('pointerMove', 160)
    at('pointerUp', 160)
    fireEvent.click(button)

    expect(press).not.toHaveBeenCalled()

    at('pointerDown', 100)
    at('pointerUp', 100)
    fireEvent.click(button)

    expect(press).toHaveBeenCalledOnce()
  })

  it('goes back to where it began where the system takes the pointer', () => {
    const { at, end } = track()

    at('pointerDown', 100)
    at('pointerMove', 160)
    at('pointerCancel', 160)

    expect(end).toHaveBeenCalledExactlyOnceWith(0, 0)
  })

  // A picture or a marked text would be carried off by the browser, and the pointer with it.
  it('keeps the browser from carrying off what is in it', () => {
    const { button } = track()

    expect(fireEvent.dragStart(button)).toBe(false)
  })

  it('does not begin where none may', () => {
    const { at, start } = track(() => false)

    at('pointerDown', 100)
    at('pointerMove', 160)

    expect(start).not.toHaveBeenCalled()
  })
})
