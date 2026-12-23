'use client'

// The frame of the active score (DESIGN.md, Interface Components): one for the grid, which travels
// from cell to cell, level and then upright, never slanted. It is only drawn: what is typed goes to
// the new score from the first moment.
import { type RefObject, useLayoutEffect, useRef } from 'react'
import { type Box, boxOf } from './box'
import { FADE } from './timing'
import { reducedMotion, tokens } from './tokens'

/** Where the frame was put, and the way it is going. */
type Placed = { last: { score: string; box: Box } | null; way: Animation | null }

const at = ({ x, y }: Box) => `${x}px ${y}px`

function place(
  element: HTMLElement,
  grid: HTMLElement,
  placed: Placed,
  cell: HTMLElement | null | undefined,
  score: string | null,
) {
  if (!cell || score === null) {
    element.hidden = true
    placed.last = null
    return
  }
  const box = boxOf(cell, grid)
  const from = placed.last
  placed.last = { score, box }
  element.hidden = false
  element.style.width = `${box.w}px`
  element.style.height = `${box.h}px`
  element.style.translate = at(box)
  const moved = !from || from.box.x !== box.x || from.box.y !== box.y
  // A way that leads where the score no longer is has nothing to show.
  if (moved) placed.way?.cancel()
  // It travels only from one score to another, not with a row that has stepped elsewhere.
  if (!from || from.score === score || !moved || !window.matchMedia) return
  if (reducedMotion()) {
    element.animate?.({ opacity: [0, 1] }, FADE * 1000)
    return
  }
  const { quick, curves } = tokens()
  const across = Math.abs(box.x - from.box.x)
  const down = Math.abs(box.y - from.box.y)
  const frames: Keyframe[] = [{ translate: at(from.box) }]
  if (across && down) {
    frames.push({
      translate: at({ ...box, y: from.box.y }),
      offset: across / (across + down),
    })
  }
  frames.push({ translate: at(box) })
  placed.way = element.animate?.(frames, { duration: quick * 1000, easing: curves.quick }) ?? null
}

/**
 * Keeps a frame on the score that `find` gives, which `score` names; null for none. It is placed
 * anew at every drawing. Returns the ref of the frame.
 */
export function useTravellingFrame(
  grid: RefObject<HTMLElement | null>,
  score: string | null,
  find: () => HTMLElement | null | undefined,
) {
  const frame = useRef<HTMLSpanElement>(null)
  const placed = useRef<Placed>({ last: null, way: null })
  const found = useRef(find)

  useLayoutEffect(() => {
    found.current = find
    if (!frame.current || !grid.current) return
    place(frame.current, grid.current, placed.current, score === null ? null : find(), score)
  })

  // A turned device or a typeface that arrives changes where the cells are.
  useLayoutEffect(() => {
    const table = grid.current?.querySelector('table')
    if (!table || !('ResizeObserver' in window)) return
    const observer = new ResizeObserver(() => {
      const last = placed.current.last
      if (!last || !frame.current || !grid.current) return
      place(frame.current, grid.current, placed.current, found.current(), last.score)
    })
    observer.observe(table)
    return () => observer.disconnect()
  }, [grid])

  return frame
}
