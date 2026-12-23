// @vitest-environment jsdom
// The toggle under the hand (DESIGN.md, The toggle). What it draws, the end-to-end tests see:
// jsdom lays nothing out, so the widths and places are given here.
import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppWindow } from './app-window'
import { Toggle } from './toggle'

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.classList.contains('dock-logo') ? 40 : 112
  })
  // The Scoreboard's word, the logo, and the Table's word stand side by side from 100 on.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const left = this.textContent === 'Table' ? 252 : 100
    return { left, right: left + 112, top: 800, bottom: 844 } as DOMRect
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function open(inView: AppWindow) {
  const drag = { start: vi.fn(), move: vi.fn(), end: vi.fn() }
  const choose = vi.fn()
  const full = { on: false, enter() {}, exit() {} }
  render(<Toggle inView={inView} onChoose={choose} drag={drag} scored full={full} />)
  const nav = screen.getByRole('navigation', { name: 'Windows' })
  const word = (name: string) => screen.getByRole('button', { name })
  type Kind = 'pointerDown' | 'pointerMove' | 'pointerUp'
  const at = (kind: Kind, x: number, { time = 0, on = nav as Element, y = 822, type = 'mouse' } = {}) => {
    const pointer = { clientX: x, clientY: y, pointerId: 1, button: 0, isPrimary: true, pointerType: type }
    const event = createEvent[kind](on, pointer)
    Object.defineProperty(event, 'timeStamp', { value: 1 + time })
    fireEvent(on, event)
  }
  /** A slow drag, at rest when it is let go. */
  const dragBy = (dx: number) => {
    at('pointerDown', 200)
    at('pointerMove', 200 + dx, { time: 100 })
    at('pointerUp', 200 + dx, { time: 900 })
  }
  const style = (name: string) => nav.style.getPropertyValue(name)
  return { drag, choose, nav, word, at, dragBy, style }
}

describe('the toggle dragged', () => {
  it('moves the accent block with the pointer, and the window as far', () => {
    const { at, drag, style, nav } = open('scoreboard')

    at('pointerDown', 200)
    at('pointerMove', 238, { time: 100 })

    expect(drag.start).toHaveBeenCalledOnce()
    // A word and the logo: 152 px from one side to the other.
    expect(drag.move).toHaveBeenLastCalledWith(0.25)
    expect(style('--at')).toBe('0.25')
    expect(nav.hasAttribute('data-dragged')).toBe(true)

    at('pointerMove', 600, { time: 200 })

    expect(drag.move).toHaveBeenLastCalledWith(1)
    expect(style('--at')).toBe('1')
  })

  it('counts how far the change has come from the window it began at', () => {
    const { at, drag, style } = open('table')

    at('pointerDown', 300)
    at('pointerMove', 262, { time: 100 })

    expect(drag.move).toHaveBeenLastCalledWith(0.25)
    expect(style('--at')).toBe('0.75')
  })

  it.each([
    ['falls back, let go short of halfway', 'scoreboard' as const, 60, false],
    ['falls over, let go past halfway', 'scoreboard' as const, 90, true],
    ['falls over from the Table', 'table' as const, -90, true],
  ])('%s', (_, from, dx, taken) => {
    const { dragBy, drag, style, nav } = open(from)

    dragBy(dx)

    expect(drag.end).toHaveBeenCalledExactlyOnceWith(taken)
    expect(style('--at')).toBe('')
    expect(nav.hasAttribute('data-dragged')).toBe(false)
  })

  it('goes on where it is thrown, however short', () => {
    const { at, drag } = open('scoreboard')

    at('pointerDown', 200)
    at('pointerMove', 210, { time: 10 })
    at('pointerMove', 240, { time: 40 })
    at('pointerUp', 240, { time: 40 })

    expect(drag.end).toHaveBeenCalledExactlyOnceWith(true)
  })

  it('takes no press with it, and is still pressed', () => {
    const { dragBy, choose, word, drag } = open('scoreboard')

    dragBy(60)
    fireEvent.click(word('Table'))
    expect(choose).not.toHaveBeenCalled()

    fireEvent.click(word('Table'))
    expect(choose).toHaveBeenCalledExactlyOnceWith('table')
    expect(drag.start).toHaveBeenCalledOnce()
  })
})

describe('the toggle before a press', () => {
  it('reaches towards the word that a pointer comes near, the more the nearer', () => {
    const { at, style, nav } = open('scoreboard')
    const near = (x: number) => at('pointerMove', x, { on: document.body })

    near(150)
    expect(style('--reach')).toBe('0')

    near(220)
    expect(Number(style('--reach'))).toBeCloseTo(0.5)
    expect(nav.hasAttribute('data-near')).toBe(true)

    near(300)
    expect(style('--reach')).toBe('1')

    near(600)
    expect(style('--reach')).toBe('0')
    expect(nav.hasAttribute('data-near')).toBe(false)
  })

  it('reaches to a finger that rests on the word, while it rests', () => {
    const { at, style, word } = open('scoreboard')

    at('pointerDown', 300, { on: word('Table'), type: 'touch' })
    expect(style('--reach')).toBe('1')

    at('pointerUp', 300, { on: word('Table'), type: 'touch' })
    expect(style('--reach')).toBe('0')
  })

  it('draws back as soon as it is pressed', () => {
    const { at, style, word } = open('scoreboard')
    at('pointerMove', 300, { on: document.body })

    fireEvent.click(word('Table'))

    expect(style('--reach')).toBe('0')
  })
})
