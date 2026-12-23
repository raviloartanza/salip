// A name takes its own width of the typeface, 100 where it fits and down to 62 where it does not,
// and only then is cut (DESIGN.md, Typography). No stylesheet knows how long a name is in its
// typeface, so the board's fields are measured.

import { type RefObject, useLayoutEffect } from 'react'
import { setStretch } from '@/ui/stretch'

const NARROWEST = 62
const STEP = 4
/** How small the names go before one is cut, on a laptop or tablet and on a phone, in px. */
const SMALLEST = 28
const SMALLEST_ON_PHONE = 20
/** What the button at the end of a row takes of its name's field, under a pointer that hovers. */
const BUTTON = '2.75rem'

const cut = (field: HTMLElement) => field.scrollWidth > field.clientWidth

/**
 * Where a name is too long at its narrowest, all names go a size smaller, down to the smallest there
 * is. The size does not change as a pointer brings a row's button to its end. Returns the size they
 * came to, or null where they keep their row's.
 */
function size(fields: HTMLInputElement[]): number | null {
  const hovers = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches
  const smallest = window.matchMedia?.('(width < 48rem)').matches ? SMALLEST_ON_PHONE : SMALLEST
  for (const field of fields) {
    setStretch(field, NARROWEST)
    const button = field.closest('.name')?.querySelector<HTMLElement>('.remove')
    if (hovers && button && !button.offsetWidth) field.style.width = `calc(100% - ${BUTTON})`
  }
  // All read, then all set.
  const long = fields.filter(cut).map((field) => {
    const style = getComputedStyle(field)
    const padding = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0)
    const given = parseFloat(style.fontSize)
    const least = Math.min(given, smallest)
    const room = (field.clientWidth - padding) / (field.scrollWidth - padding)
    return { field, least, size: Math.max(least, Math.floor(given * room)) }
  })
  let shared = Infinity
  for (const each of long) {
    let { size } = each
    each.field.style.fontSize = `${size}px`
    // Letters are not quite as small as their size's number says: it may take a pixel or two more.
    while (size > each.least && cut(each.field)) each.field.style.fontSize = `${--size}px`
    shared = Math.min(shared, size)
  }
  for (const field of fields) {
    // The names share one size: that of the one that needs the smallest.
    if (long.length) field.style.fontSize = `${shared}px`
    field.style.width = ''
  }
  return long.length ? shared : null
}

export function fitNames(board: Element) {
  const fields = [...board.querySelectorAll<HTMLInputElement>('input[data-name]')]
  // A browser gives both widths in whole pixels, and cuts a name that is over its field by a part
  // of one: with a pixel less room while the names are measured, that one is found too.
  for (const field of fields) field.style.borderInlineEndWidth = '1px'
  fit(fields)
  for (const field of fields) field.style.borderInlineEndWidth = ''
}

function fit(fields: HTMLInputElement[]) {
  for (const field of fields) field.style.fontSize = ''
  const shared = size(fields)
  // Said on the table, for the stylesheet: a rank on a phone is no larger than the names.
  const table = fields[0]?.closest('table')
  if (shared === null) table?.style.removeProperty('--names')
  else table?.style.setProperty('--names', `${shared}px`)
  for (const field of fields) setStretch(field, null)
  let long = fields
  for (let stretch = 100; stretch > NARROWEST; ) {
    // All read, then all set: one layout a step, however many names there are.
    long = long.filter(cut)
    if (!long.length) return
    stretch = Math.max(NARROWEST, stretch - STEP)
    for (const field of long) setStretch(field, stretch)
  }
}

/**
 * Fits the names again as they or their number change, or the board's size or a field's, or the
 * typeface.
 */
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
    // A field shrinks as the button of its row is shown.
    for (const field of element.querySelectorAll('input[data-name]')) observer?.observe(field)
    return () => {
      gone = true
      observer?.disconnect()
    }
  }, [board, names])
}
