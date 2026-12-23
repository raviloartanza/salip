'use client'

// Column response (DESIGN.md, Effects): the column under the pointer or the finger widens by a
// quarter and its letters widen, and the others give way evenly. The columns do not take new widths,
// which would lay the board out at every frame: they move, and the held one is lengthened by a block
// of its ground. Only its own letters change their width.
import { type RefObject, useEffect } from 'react'
import { tokens } from './tokens'
import { widened } from './widen'

const WIDENS = 0.25
/** How much wider the letters get, on the width axis, and the widest they are anywhere. */
const LETTERS = 25
const WIDEST = 125
const STAYS_MS = 1500

/** What a text takes across its column, and along it. */
function sizeOf(text: Element) {
  const range = document.createRange()
  range.selectNodeContents(text)
  return range.getBoundingClientRect?.() ?? new DOMRect()
}

/**
 * How much a column that is left `width` wide has to narrow its letters to keep them whole: 1 where
 * it has the room.
 */
function narrowing(column: HTMLElement, width: number) {
  const style = getComputedStyle(column)
  const inside = width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
  const total = sizeOf(column.querySelector(':scope > [data-total]')!).width
  const name = column.querySelector(':scope > .column-name > [data-name]')!
  // The glyphs of a name reach less far across than the line that holds them.
  const used = Math.max(total, sizeOf(name).width * 0.8)
  return used > 0 ? Math.min(1, inside / used) : 1
}

/**
 * The width the letters of `text` widen to without outgrowing `room`. It is tried on a copy, so
 * that the text itself has only the one change to move through.
 */
function widen(text: HTMLElement, along: 'width' | 'height', room: number) {
  const from = parseFloat(text.style.getPropertyValue('--stretch')) || 100
  const probe = text.cloneNode(true) as HTMLElement
  probe.style.cssText = `${text.style.cssText};position:absolute;visibility:hidden;overflow:visible`
  text.after(probe)
  let stretch = Math.min(WIDEST, from + LETTERS)
  for (; stretch > from; stretch -= 3) {
    probe.style.fontStretch = `${stretch}%`
    if (sizeOf(probe)[along] <= room) break
  }
  probe.remove()
  return Math.max(from, stretch)
}

function hold(columns: HTMLElement[], held: HTMLElement) {
  const widths = columns.map((column) => column.getBoundingClientRect().width)
  const h = columns.indexOf(held)
  if (h < 0 || columns.length < 2) return
  const grow = widths[h] * WIDENS
  const give = grow / (columns.length - 1)
  // Read for all before any is moved.
  const narrowed = columns.map((column, i) => (i === h ? 1 : narrowing(column, widths[i] - give)))

  const name = held.querySelector<HTMLElement>(':scope > .column-name > [data-name]')!
  const total = held.querySelector<HTMLElement>(':scope > [data-total]')!
  const nameStretch = widen(name, 'height', name.parentElement!.clientHeight - 2)
  const totalStretch = widen(total, 'width', total.clientWidth + grow)

  let shift = 0
  columns.forEach((column, i) => {
    column.style.setProperty('--shift', `${shift}px`)
    column.style.setProperty('--give', String(narrowed[i]))
    shift += i === h ? grow : -give
    column.toggleAttribute('data-held', i === h)
    for (const text of column.querySelectorAll<HTMLElement>('[data-name], [data-total]')) {
      text.style.removeProperty('--held-stretch')
    }
  })
  held.style.setProperty('--grow', `${grow}px`)
  name.style.setProperty('--held-stretch', `${nameStretch}%`)
  total.style.setProperty('--held-stretch', `${totalStretch}%`)
  widened(grow)
}

function release(columns: HTMLElement[]) {
  widened(0)
  for (const column of columns) {
    column.style.removeProperty('--shift')
    column.style.removeProperty('--give')
    column.removeAttribute('data-held')
    for (const text of column.querySelectorAll<HTMLElement>('[data-name], [data-total]')) {
      text.style.removeProperty('--held-stretch')
    }
  }
}

/** Takes all of it away at once, so that the list is the plain layout again. */
function clear(list: HTMLElement) {
  widened(0)
  delete list.dataset.response
  for (const column of list.querySelectorAll<HTMLElement>(':scope > [data-column]')) {
    release([column])
    column.style.removeProperty('--grow')
    if (!column.style.cssText) column.removeAttribute('style')
  }
}

/**
 * Lets the columns of the live list on `board` answer the pointer and the finger. `shown` is what
 * they stand for: with new standings, or as soon as they are not `still`, they are plain again.
 */
export function useColumnResponse(
  board: RefObject<HTMLElement | null>,
  still: boolean,
  shown: unknown,
) {
  useEffect(() => {
    const list = board.current?.querySelector<HTMLElement>(':scope > [data-columns]')
    if (!still || !list) return
    let held: HTMLElement | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    const columns = () => [...list.querySelectorAll<HTMLElement>(':scope > [data-column]')]
    const columnAt = (target: EventTarget | null) =>
      (target as Element | null)?.closest?.<HTMLElement>('[data-column]') ?? null

    const take = (column: HTMLElement | null) => {
      clearTimeout(timer)
      if (!column || column === held) return
      // A list that scrolls sideways has more columns than it can hold: they stay as they are.
      if (!list.dataset.response && list.scrollWidth > list.clientWidth) return
      held = column
      list.dataset.response = ''
      hold(columns(), column)
    }
    const letGo = () => {
      clearTimeout(timer)
      held = null
      release(columns())
      // Once they are back, nothing is left of it.
      timer = setTimeout(() => clear(list), tokens().step * 1000 + 50)
    }

    const over = (event: PointerEvent) =>
      event.pointerType === 'mouse' && take(columnAt(event.target))
    const out = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' && !list.contains(event.relatedTarget as Node)) letGo()
    }
    const down = (event: PointerEvent) =>
      event.pointerType !== 'mouse' && take(columnAt(event.target))
    // A finger's column returns by itself, a while after the finger has gone.
    const up = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' || !held) return
      clearTimeout(timer)
      timer = setTimeout(letGo, STAYS_MS)
    }
    const resized = () => {
      held = null
      clear(list)
    }

    list.addEventListener('pointerover', over)
    list.addEventListener('pointerout', out)
    list.addEventListener('pointerdown', down)
    list.addEventListener('pointerup', up)
    list.addEventListener('pointercancel', up)
    window.addEventListener('resize', resized)
    return () => {
      clearTimeout(timer)
      list.removeEventListener('pointerover', over)
      list.removeEventListener('pointerout', out)
      list.removeEventListener('pointerdown', down)
      list.removeEventListener('pointerup', up)
      list.removeEventListener('pointercancel', up)
      window.removeEventListener('resize', resized)
      clear(list)
    }
  }, [board, still, shown])
}
