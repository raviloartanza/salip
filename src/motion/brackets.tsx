'use client'

import { useLayoutEffect, useRef } from 'react'

/**
 * The target brackets: four corners that snap on to the active cell and travel to the next one.
 * They lie in the scroll area, above the cells and under the columns and the row that stay.
 */
export function Brackets() {
  const overlay = useRef<HTMLDivElement>(null)

  // After every render of the panel, which is whenever the active cell can have moved.
  useLayoutEffect(() => {
    const brackets = overlay.current!
    const scroller = brackets.parentElement!
    const place = () => {
      const cell = scroller.querySelector<HTMLElement>('td[data-active]')
      brackets.hidden = !cell
      if (!cell) return
      const area = scroller.getBoundingClientRect()
      const box = cell.getBoundingClientRect()
      const x = box.left - area.left + scroller.scrollLeft
      const y = box.top - area.top + scroller.scrollTop
      brackets.style.transform = `translate(${x}px, ${y}px)`
      brackets.style.width = `${box.width}px`
      brackets.style.height = `${box.height}px`
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  })

  return (
    <div ref={overlay} data-brackets aria-hidden hidden className="brackets">
      <span />
    </div>
  )
}
