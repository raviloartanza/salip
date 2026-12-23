// @vitest-environment jsdom
// The forms of the cursor, and when the drawn one runs. How it looks, and that it is where the
// pointer is, the end-to-end tests see.
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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
  ])('is the cross over %s', (_, markup) => expect(on(markup)).toBe('link'))

  it.each([
    ['a text field', '<input type="text" data-on />'],
    ['a field of no type', '<input data-on />'],
    ['a number', '<input type="number" data-on />'],
    ['a text area', '<textarea data-on></textarea>'],
  ])('is the caret over %s', (_, markup) => expect(on(markup)).toBe('text'))

  it.each([
    ['a disabled button', '<button disabled><span data-on>Go</span></button>'],
    ['a disabled field', '<input disabled data-on />'],
    ['a button that says it is disabled', '<button aria-disabled="true" data-on>Wait</button>'],
  ])('is the minus over %s', (_, markup) => expect(on(markup)).toBe('off'))

  it.each([
    ['the page', '<p data-on>Text</p>'],
    ['a locked score', '<input readonly data-on />'],
    ['a button that is not disabled after all', '<div aria-disabled="false" data-on></div>'],
  ])('is the plus over %s', (_, markup) => expect(on(markup)).toBe('rest'))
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

  it('lengthens its level arm as a column widens', () => {
    render(<Cursor />)

    act(() => void window.dispatchEvent(new CustomEvent('salip:widen', { detail: 53 })))

    expect(drawn().style.getPropertyValue('--widen')).toBe('53px')
  })

  it('leaves the system cursor behind it when it goes', () => {
    const view = render(<Cursor />)
    pointer('pointermove', 'mouse')

    view.unmount()

    expect(running()).toBe(false)
  })
})

describe('the ground under the cursor', () => {
  const over = (markup: string, more: object = {}) => {
    render(<Cursor />)
    const host = document.body.appendChild(document.createElement('div'))
    host.innerHTML = markup
    const target = host.querySelector('[data-on]')!
    act(() => {
      const event = new Event('pointermove', { bubbles: true })
      Object.assign(event, { pointerType: 'mouse', clientX: 40, clientY: 30, ...more })
      fireEvent(target, event)
    })
    return drawn().dataset.ground
  }

  it.each([
    ['the selected tab', '<div class="on-ink"><button aria-selected="true" data-on>T</button></div>'],
    ['the chosen word of a choice', '<div class="choice"><input type="radio" checked data-on /></div>'],
  ])('is the accent on %s', (_, markup) => expect(over(markup)).toBe('accent'))

  it('is the ink on a word that is not chosen, in an ink panel', () => {
    expect(over('<div class="on-ink choice"><input type="radio" data-on /></div>')).toBe('ink')
  })

  // A modal dialog answers for the whole screen: around its box lies the field it pushed before it.
  it('is the field beside the box of a dialog, and the ink in it', () => {
    const box = { left: 0, top: 0, right: 100, bottom: 100 }
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(box as DOMRect)
    const markup = '<dialog class="on-ink" open data-on></dialog>'

    expect(over(markup, { clientX: 40, clientY: 30 })).toBe('ink')
    expect(over(markup, { clientX: 400, clientY: 30 })).toBe('field')

    vi.restoreAllMocks()
  })
})
