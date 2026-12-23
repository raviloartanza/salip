// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useRounds } from './use-rounds'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** The heads of rank, name, one round, and total, in a board `width` wide. jsdom lays out nothing. */
function board() {
  const size = { width: 600 }
  const widths: Record<string, number> = { rank: 40, name: 120, score: 72, total: 80 }
  const scroller = document.createElement('div')
  scroller.innerHTML = `<table><thead><tr>${Object.keys(widths)
    .map((part) => `<th data-part="${part}"></th>`)
    .join('')}</tr></thead></table>`
  Object.defineProperty(scroller, 'clientWidth', { get: () => size.width })
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return widths[this.dataset.part ?? ''] ?? 0
  })
  return { scroller, size }
}

describe('the rounds that fit', () => {
  it('are shown anew from the round in play when their number changes, as a device turns', () => {
    let resized = () => {}
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resized = callback
        }
        observe() {}
        disconnect() {}
      },
    )
    const { scroller, size } = board()
    const refit = vi.fn()
    renderHook(() => useRounds({ current: scroller }, 10, refit))

    // As the board appears, and at a size that holds as many, nothing is scrolled.
    act(() => resized())
    size.width = 610
    act(() => resized())
    expect(refit).not.toHaveBeenCalled()

    size.width = 312
    act(() => resized())

    expect(scroller.style.getPropertyValue('--visible')).toBe('1')
    expect(refit).toHaveBeenCalledOnce()
  })
})
