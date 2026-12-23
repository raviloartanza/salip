'use client'

// Column rise and letter roll, the first view of the Scoreboard (DESIGN.md, Effects). The
// stylesheet plays it (globals.css), so that it starts with the first paint and waits for no script
// and no library. Here are the letters and figures that roll, and the moment it is over.
import { type CSSProperties, type RefObject, useLayoutEffect } from 'react'
import { graphemes, rollCells } from './text'

/** A letter or figure is drawn by the stylesheet, so that no text is on the page twice. */
const place = (order: number) => ({ '--l': order }) as CSSProperties

/** The letters of a name, to lie over the name itself. */
export function RollingName({ name }: { name: string }) {
  return (
    <span aria-hidden className="column-name column-over">
      <span data-letters>
        {graphemes(name).map((letter, i) => (
          <span key={i} data-ch={letter} style={place(i)} />
        ))}
      </span>
    </span>
  )
}

/** The figures of a total, the last of which rolls in first. */
export function RollingTotal({ total }: { total: string }) {
  return (
    <span aria-hidden className="column-total column-over">
      {rollCells('', total).map(({ to, order }, i) => (
        <span key={i} className="roll-cell">
          <span data-ch={to} style={place(order!)} />
        </span>
      ))}
    </span>
  )
}

/** Calls `done` once the rise on `root` has played out, or at once where nothing plays. */
export function useRiseEnd(
  root: RefObject<HTMLElement | null>,
  rising: boolean,
  drawn: unknown,
  done: () => void,
) {
  useLayoutEffect(() => {
    if (!rising) return
    let live = true
    let timer: ReturnType<typeof setTimeout> | undefined
    // Asked for once the first frame is on the screen. Asked at once, the page would be laid out
    // inside the task that draws it, which on a slow phone holds back a tap.
    const frame = requestAnimationFrame(() => {
      timer = setTimeout(() => {
        const running = root.current?.getAnimations?.({ subtree: true }) ?? []
        // One that was cancelled, with the column it was on, is over too.
        Promise.allSettled(running.map((animation) => animation.finished)).then(
          () => live && done(),
        )
      })
    })
    return () => {
      live = false
      cancelAnimationFrame(frame)
      clearTimeout(timer)
    }
    // Columns that came with another match have animations of their own.
  }, [root, rising, drawn, done])
}
