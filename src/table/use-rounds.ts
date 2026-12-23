'use client'

// How the rounds lie on the board and which of them is in view. The stylesheet gives the widths
// (DESIGN.md, Layout: they share the width, or a phone shows one); here they are counted and the
// board is scrolled, a round at a time.
import { type RefObject, useLayoutEffect, useRef, useState } from 'react'

/** The narrowest a round is where several stand side by side, in px. */
const NARROWEST = 72

const widthOf = (element: Element | null | undefined) =>
  (element as HTMLElement | null | undefined)?.offsetWidth ?? 0

/** The column heads of rank, name, one round, and total. */
function columns(scroller: HTMLElement) {
  const head = (part: string) => scroller.querySelector(`thead [data-part="${part}"]`)
  return {
    rank: widthOf(head('rank')),
    name: widthOf(head('name')),
    round: widthOf(head('score')),
    total: widthOf(head('total')),
    height: widthOf(head('rank')) && (scroller.querySelector('thead') as HTMLElement).offsetHeight,
  }
}

/** Scrolls sideways as little as brings `cell` clear of the columns that stay. */
function across(scroller: HTMLElement, cell: HTMLElement) {
  const { rank, name, total } = columns(scroller)
  const left = cell.offsetLeft - rank - name
  const right = cell.offsetLeft + cell.offsetWidth + total - scroller.clientWidth
  if (scroller.scrollLeft > left) scroller.scrollLeft = left
  else if (scroller.scrollLeft < right) scroller.scrollLeft = right
}

/** Brings a score clear of the columns and the head that stay. */
export function reveal(scroller: HTMLElement, field: HTMLElement) {
  const cell = field.closest('td')
  if (!cell) return
  across(scroller, cell)
  // Rows that are on their way are read where they will be.
  const row = cell.parentElement!
  const top = row.offsetTop - columns(scroller).height
  const bottom = row.offsetTop + row.offsetHeight - scroller.clientHeight
  if (scroller.scrollTop > top) scroller.scrollTop = top
  else if (scroller.scrollTop < bottom) scroller.scrollTop = bottom
}

/** Brings `round` into view, with as many of those before it as fit. */
export function showRound(scroller: HTMLElement, round: number) {
  const head = scroller.querySelector<HTMLElement>(`thead [data-col="${round}"]`)
  if (head) across(scroller, head)
}

/**
 * The round at the left of those in view, and what reads it anew. `refit` runs where another number
 * of rounds comes to fit, as when a device turns: the board keeps its place in px, which is then
 * another round.
 */
export function useRounds(
  scroller: RefObject<HTMLElement | null>,
  count: number,
  refit: () => void,
) {
  const [first, setFirst] = useState(1)
  const refitted = useRef(refit)
  useLayoutEffect(() => {
    refitted.current = refit
  })

  // As many rounds as fit at their narrowest share the width, whole.
  useLayoutEffect(() => {
    const element = scroller.current
    if (!element || !window.ResizeObserver) return
    let before = 0
    const fit = () => {
      const { rank, name, total } = columns(element)
      // A board that is not laid out, behind the Scoreboard, has nothing to count.
      if (!rank) return
      const room = element.clientWidth - rank - name - total
      const visible = Math.max(1, Math.floor(room / NARROWEST))
      element.style.setProperty('--visible', `${visible}`)
      if (before && visible !== before) refitted.current()
      before = visible
    }
    // Before the first scroll that reads the widths.
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(element)
    return () => observer.disconnect()
  }, [scroller])

  const onScroll = () => {
    const element = scroller.current!
    const { round } = columns(element)
    if (round) setFirst(Math.round(element.scrollLeft / round) + 1)
  }

  return { first: Math.min(first, count), onScroll }
}
