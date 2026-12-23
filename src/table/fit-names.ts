// A name takes its own width of the typeface, 100 where it fits and down to 62 where it does not,
// and only then is cut (DESIGN.md, Typography). No stylesheet knows how long a name is in its
// typeface, so the board's fields are measured.

import { type RefObject, useLayoutEffect } from 'react'

const NARROWEST = 62
const STEP = 4

export function fitNames(board: Element) {
  let cut = [...board.querySelectorAll<HTMLInputElement>('input[data-name]')]
  for (const field of cut) field.style.fontStretch = ''
  for (let stretch = 100; stretch > NARROWEST; ) {
    // All read, then all set: one layout a step, however many names there are.
    cut = cut.filter((field) => field.scrollWidth > field.clientWidth)
    if (!cut.length) return
    stretch = Math.max(NARROWEST, stretch - STEP)
    for (const field of cut) field.style.fontStretch = `${stretch}%`
  }
}

/** Fits the names again as they or their number change, or the board's size, or the typeface. */
export function useFittedNames(board: RefObject<HTMLElement | null>, names: string) {
  useLayoutEffect(() => {
    const element = board.current
    if (!element) return
    let gone = false
    const fit = () => {
      if (!gone) fitNames(element)
    }
    fit()
    if (document.fonts && document.fonts.status !== 'loaded') void document.fonts.ready.then(fit)
    const observer = window.ResizeObserver ? new ResizeObserver(fit) : null
    observer?.observe(element)
    return () => {
      gone = true
      observer?.disconnect()
    }
  }, [board, names])
}
