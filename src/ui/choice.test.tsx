// @vitest-environment jsdom
import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Choice } from './choice'

afterEach(cleanup)

const OPTIONS: ['dark' | 'light', string][] = [
  ['dark', 'Dark'],
  ['light', 'Light'],
]

const radio = (name: string) => screen.getByRole<HTMLInputElement>('radio', { name })

describe('a choice', () => {
  it('is a named group of which one is chosen', () => {
    render(<Choice legend="Theme" options={OPTIONS} value="light" onChoose={() => {}} />)

    expect(screen.getByRole('group', { name: 'Theme' })).toBeTruthy()
    expect(radio('Light').checked).toBe(true)
    expect(radio('Dark').checked).toBe(false)
    expect(radio('Light').name).toBe(radio('Dark').name)
  })

  it('tells what was chosen', () => {
    const choose = vi.fn()
    render(<Choice legend="Theme" options={OPTIONS} value="light" onChoose={choose} />)

    fireEvent.click(radio('Dark'))

    expect(choose).toHaveBeenCalledExactlyOnceWith('dark')
  })

  it('says where the accent stands, for the block that slides there', () => {
    render(<Choice legend="Theme" options={OPTIONS} value="light" onChoose={() => {}} />)

    const group = screen.getByRole('group').querySelector<HTMLElement>('.slider')!

    expect(group.style.getPropertyValue('--n')).toBe('2')
    expect(group.style.getPropertyValue('--i')).toBe('1')
  })

  it('takes nothing when it is disabled', () => {
    render(<Choice legend="Theme" options={OPTIONS} value="light" onChoose={() => {}} disabled />)

    expect(radio('Dark').matches(':disabled')).toBe(true)
  })
})

// Three options of 100 px each, from 0 on.
describe('a choice that is dragged', () => {
  const THREE: ['a' | 'b' | 'c', string][] = [
    ['a', 'One'],
    ['b', 'Two'],
    ['c', 'Three'],
  ]

  function open(disabled = false) {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(100)
    const choose = vi.fn()
    render(<Choice legend="Count" options={THREE} value="a" onChoose={choose} disabled={disabled} />)
    const slider = screen.getByRole('group').querySelector<HTMLElement>('.slider')!
    type Kind = 'pointerDown' | 'pointerMove' | 'pointerUp'
    const at = (kind: Kind, x: number, time: number) => {
      const pointer = { clientX: x, clientY: 0, pointerId: 1, button: 0, isPrimary: true }
      const event = createEvent[kind](slider, pointer)
      Object.defineProperty(event, 'timeStamp', { value: 1 + time })
      fireEvent(slider, event)
    }
    return { choose, slider, at }
  }

  afterEach(() => vi.restoreAllMocks())

  it('takes the block with it, and chooses only as it is let go', () => {
    const { choose, slider, at } = open()

    at('pointerDown', 50, 0)
    at('pointerMove', 200, 100)

    expect(slider.style.getPropertyValue('--at')).toBe('1.5')
    expect(choose).not.toHaveBeenCalled()

    at('pointerUp', 200, 900)

    expect(choose).toHaveBeenCalledExactlyOnceWith('c')
    expect(slider.style.getPropertyValue('--at')).toBe('')
    expect(slider.hasAttribute('data-dragged')).toBe(false)
  })

  it('chooses nothing where it is let go back where it was', () => {
    const { choose, at } = open()

    at('pointerDown', 50, 0)
    at('pointerMove', 90, 100)
    at('pointerUp', 90, 900)

    expect(choose).not.toHaveBeenCalled()
  })

  it('goes on to the next where it is thrown', () => {
    const { choose, at } = open()

    at('pointerDown', 50, 0)
    at('pointerMove', 60, 10)
    at('pointerMove', 90, 40)
    at('pointerUp', 90, 40)

    expect(choose).toHaveBeenCalledExactlyOnceWith('b')
  })

  it('is not dragged where it is disabled', () => {
    const { slider, at } = open(true)

    at('pointerDown', 50, 0)
    at('pointerMove', 200, 100)

    expect(slider.hasAttribute('data-dragged')).toBe(false)
  })
})
