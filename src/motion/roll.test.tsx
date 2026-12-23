// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Figure } from './roll'

let ends: (() => void)[] = []
beforeEach(() => {
  ends = []
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  // One animation for what rolls, which the test ends.
  Element.prototype.getAnimations = () =>
    [{ finished: new Promise<void>((done) => ends.push(done)) }] as unknown as Animation[]
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  delete (Element.prototype as { getAnimations?: unknown }).getAnimations
})

const over = (root: HTMLElement) => root.querySelector('.figure-over')
const rolled = (root: HTMLElement) =>
  [...over(root)!.querySelectorAll('[data-ch]')].map((cell) => cell.getAttribute('data-ch'))

describe('a figure', () => {
  it('stands still as it is first drawn', () => {
    const view = render(<Figure value={20}>20</Figure>)

    expect(over(view.container)).toBeNull()
  })

  it('rolls upwards when it grows, and says only what it now is', async () => {
    const view = render(<Figure value={9}>9</Figure>)

    view.rerender(<Figure value={12}>12</Figure>)

    expect(view.container.textContent).toBe('12')
    expect(over(view.container)!.getAttribute('aria-hidden')).toBe('true')
    expect(over(view.container)!.getAttribute('data-roll')).toBe('up')
    expect(rolled(view.container)).toContain('9')
    expect(rolled(view.container)).toContain('1')
    expect(rolled(view.container)).toContain('2')

    await act(async () => ends.forEach((end) => end()))

    expect(over(view.container)).toBeNull()
  })

  it('rolls downwards when it falls', () => {
    const view = render(<Figure value={5}>5</Figure>)

    view.rerender(<Figure value={-3}>−3</Figure>)

    expect(over(view.container)!.getAttribute('data-roll')).toBe('down')
  })

  it('does not roll without anyone to see it', () => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    const view = render(<Figure value={5}>5</Figure>)

    view.rerender(<Figure value={8}>8</Figure>)

    expect(over(view.container)).toBeNull()
    vi.restoreAllMocks()
  })
})
