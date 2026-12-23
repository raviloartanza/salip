// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Flap } from './flap'

let ends: (() => void)[] = []
beforeEach(() => {
  ends = []
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  // One animation for what falls, which the test ends.
  Element.prototype.getAnimations = () =>
    [{ finished: new Promise<void>((done) => ends.push(done)) }] as unknown as Animation[]
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  delete (Element.prototype as { getAnimations?: unknown }).getAnimations
})

const over = (root: HTMLElement) => root.querySelector('.flap-over')
/** What the falling flaps show before and after, figure by figure. */
const falling = (root: HTMLElement) =>
  [...root.querySelectorAll('.flap-cell')].map((cell) => [
    cell.querySelector('.flap-old-top')!.getAttribute('data-ch'),
    cell.querySelector('.flap-new-bottom')!.getAttribute('data-ch'),
  ])

describe('a flap', () => {
  it('stands still as it is first drawn', () => {
    const view = render(<Flap value="20" />)

    expect(over(view.container)).toBeNull()
    expect(view.container.textContent).toBe('20')
  })

  it('lets each figure that changes fall, one after another, and says only what it now is', async () => {
    const view = render(<Flap value="19" />)

    view.rerender(<Flap value="25" />)

    expect(view.container.textContent).toBe('25')
    expect(over(view.container)!.getAttribute('aria-hidden')).toBe('true')
    expect(falling(view.container)).toEqual([
      ['1', '2'],
      ['9', '5'],
    ])
    const turns = [...view.container.querySelectorAll<HTMLElement>('.flap-cell')]
    expect(turns.map((cell) => cell.style.getPropertyValue('--l'))).toEqual(['0', '1'])

    await act(async () => ends.forEach((end) => end()))

    expect(over(view.container)).toBeNull()
  })

  it('leaves a figure that stays as it is where it stands', () => {
    const view = render(<Flap value="19" set="end" />)

    view.rerender(<Flap value="109" set="end" />)

    expect(falling(view.container)).toEqual([
      ['\u200b', '1'],
      ['1', '0'],
    ])
  })

  it('falls as one where the whole text is one flap', () => {
    const view = render(<Flap value="Off" whole />)

    view.rerender(<Flap value="Live" whole />)

    expect(falling(view.container)).toEqual([['Off', 'Live']])
  })

  it('waits while its text is being written, and then falls from what it was', () => {
    const view = render(<Flap value="" />)

    view.rerender(<Flap value="1" held />)
    view.rerender(<Flap value="12" held />)
    expect(over(view.container)).toBeNull()

    view.rerender(<Flap value="12" />)

    expect(falling(view.container)).toEqual([
      ['\u200b', '1'],
      ['\u200b', '2'],
    ])
  })

  it('does not fall without anyone to see it', () => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    const view = render(<Flap value="5" />)

    view.rerender(<Flap value="8" />)

    expect(over(view.container)).toBeNull()
  })
})
