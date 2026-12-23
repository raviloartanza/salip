// @vitest-environment jsdom
// The forms of the cursor, and when the drawn one runs. How it looks, and that it is where the
// pointer is, the end-to-end tests see.
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DRAWN_TOGETHER } from '@/ui/dock'
import { Cursor, formOf } from './cursor'

const media = { fine: true, forced: false }
beforeEach(() => {
  media.fine = true
  media.forced = false
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return query.includes('forced') ? media.forced : media.fine
    },
    addEventListener() {},
    removeEventListener() {},
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

const on = (markup: string, selector = '[data-on]') => {
  document.body.innerHTML = markup
  return formOf(document.querySelector(selector)!)
}

describe('the form of the cursor', () => {
  it.each([
    ['a button', '<button><span data-on>Go</span></button>'],
    ['a link', '<a href="/" data-on>Home</a>'],
    ['a label of a field', '<label for="x" data-on>Name</label>'],
    ['a summary', '<details><summary data-on>More</summary></details>'],
    ['a checkbox', '<input type="checkbox" data-on />'],
    ['a text field', '<input type="text" data-on />'],
    ['a field of no type', '<input data-on />'],
    ['a text area', '<textarea data-on></textarea>'],
  ])('is the cross over %s', (_, markup) => expect(on(markup)).toBe('cross'))

  it.each([
    ['the page', '<p data-on>Text</p>'],
    ['a disabled button', '<button disabled><span data-on>Go</span></button>'],
    ['a disabled field', '<input disabled data-on />'],
    ['a button that says it is disabled', '<button aria-disabled="true" data-on>Wait</button>'],
    ['a locked score', '<input readonly data-on />'],
  ])('is the plus over %s', (_, markup) => expect(on(markup)).toBe('plus'))
})

const drawn = () => document.querySelector<HTMLElement>('.cursor')!
const running = () => document.documentElement.hasAttribute('data-cursor')
const pointer = (type: string, pointerType: 'mouse' | 'touch', more: object = {}) =>
  act(() => {
    const event = new Event(type, { bubbles: true })
    Object.assign(event, { pointerType, clientX: 40, clientY: 30, button: 0, ...more })
    fireEvent(document.body, event)
  })

describe('the drawn cursor', () => {
  it('takes the place of the system one at the first movement of a mouse', () => {
    render(<Cursor />)
    expect(running()).toBe(false)

    pointer('pointermove', 'mouse')

    expect(running()).toBe(true)
    expect(drawn().hidden).toBe(false)
    expect(drawn().style.transform).toBe('translate3d(40px, 30px, 0px)')
    expect(drawn().getAttribute('aria-hidden')).toBe('true')
  })

  it('is drawn in while pressed', () => {
    render(<Cursor />)
    pointer('pointermove', 'mouse')

    pointer('pointerdown', 'mouse')
    expect(drawn().hasAttribute('data-pressed')).toBe(true)

    pointer('pointerup', 'mouse')
    expect(drawn().hasAttribute('data-pressed')).toBe(false)
  })

  it('gives way to the system one for a finger', () => {
    render(<Cursor />)
    pointer('pointermove', 'mouse')

    pointer('pointerdown', 'touch')

    expect(running()).toBe(false)
    expect(drawn().hidden).toBe(true)
  })

  it('gives way as the mouse leaves the window', () => {
    render(<Cursor />)
    pointer('pointermove', 'mouse')

    pointer('pointerout', 'mouse', { relatedTarget: null })

    expect(running()).toBe(false)
  })

  it.each([
    ['on a touch screen', () => (media.fine = false)],
    ['in forced colours', () => (media.forced = true)],
  ])('does not run %s', (_, set) => {
    set()
    render(<Cursor />)

    pointer('pointermove', 'mouse')

    expect(running()).toBe(false)
  })

  const key = (name: string) => act(() => void fireEvent.keyDown(document.body, { key: name }))
  const away = () => drawn().hasAttribute('data-away')

  it.each([
    ['while a key is typed', () => key('7')],
    ['when the toggle draws together', () => act(() => void window.dispatchEvent(new Event(DRAWN_TOGETHER)))],
  ])('leaves %s, and the next movement brings it back', (_, gone) => {
    render(<Cursor />)
    pointer('pointermove', 'mouse')

    gone()
    expect(away()).toBe(true)
    // The system's cursor does not take its place.
    expect(running()).toBe(true)
    // What changes under a pointer that stands still is no movement of it.
    pointer('pointerover', 'mouse')
    expect(away()).toBe(true)

    pointer('pointermove', 'mouse')
    expect(away()).toBe(false)
  })

  it.each(['Shift', 'Control', 'Alt', 'Meta'])('stays at %s alone, which types nothing', (name) => {
    render(<Cursor />)
    pointer('pointermove', 'mouse')

    key(name)

    expect(away()).toBe(false)
  })

  it('leaves the system cursor behind it when it goes', () => {
    const view = render(<Cursor />)
    pointer('pointermove', 'mouse')

    view.unmount()

    expect(running()).toBe(false)
  })
})
