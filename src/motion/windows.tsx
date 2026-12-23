'use client'

// Change of window (DESIGN.md, Effects): the Scoreboard's columns narrow and leave through the left
// edge while the Table's panels come in from the right, and the other way round on the way back.
// The Table's ground moves with the right edge of the last column, so that nothing ever overlaps.
import { type RefObject, useLayoutEffect, useRef } from 'react'
import { useGSAP } from './setup'
import { BEATS } from './timing'
import { tokens } from './tokens'

/** How far behind its ground a panel starts, against the width of the screen. */
const BEHIND = 0.25

/**
 * Plays one change in `windows`, to `to`. The movement is given to the browser and not written on
 * the elements, so that nothing is left on them however it ends.
 */
export function WindowMotion({
  windows,
  to,
  onDone,
}: {
  windows: RefObject<HTMLElement | null>
  to: 'scoreboard' | 'table'
  onDone: () => void
}) {
  const done = useRef(onDone)
  useLayoutEffect(() => void (done.current = onDone))

  useGSAP(() => {
    const playing: Animation[] = []
    let over = false
    const end = () => !over && done.current()
    // Once React has drawn all that the change brings with it, and before the screen shows it.
    queueMicrotask(() => {
      const root = windows.current
      if (over || !root) return
      const { travel, curves } = tokens()
      const area = root.getBoundingClientRect()
      const move = (element: Element, away: string, arriving: boolean, place: number) =>
        element.animate?.(
          {
            transform: arriving ? [away, 'none'] : ['none', away],
            transformOrigin: ['0 50%', '0 50%'],
          },
          {
            duration: travel * 1000,
            delay: place * BEATS.window * 1000,
            easing: curves.travel,
            fill: 'both',
          },
        )

      const moves: [Element, string, boolean, number][] = []
      const toTable = to === 'table'
      // The place in the queue of the last column, which the Table's ground moves with.
      let last = 0
      // The last picture's bands and standings leave and arrive as the columns do.
      for (const list of root.querySelectorAll('.board :is(.columns, .champions, .final)')) {
        const columns = [...list.children]
        columns.forEach((column, i) => {
          // Closed up into the left edge.
          const from = column.getBoundingClientRect().left - area.left
          const away = `translateX(${-from}px) scaleX(0)`
          // They leave from the left, and come back the other way round.
          moves.push([column, away, !toTable, toTable ? i : columns.length - 1 - i])
        })
        last = Math.max(last, columns.length - 1)
      }
      const all = [...root.querySelectorAll('[data-panel]')]
      const ground = all[0]?.closest('.window')
      // Where there are tabs, one panel is in view, and only that one takes a step.
      const panels = all.filter((panel) => getComputedStyle(panel).visibility !== 'hidden')
      const behindScoreboard = toTable ? last : 0
      if (ground) {
        moves.push([ground, `translateX(${area.width}px)`, toTable, behindScoreboard])
      }
      panels.forEach((panel, i) => {
        const away = `translateX(${area.width * BEHIND}px)`
        moves.push([panel, away, toTable, behindScoreboard + i])
      })
      for (const each of moves) {
        const animation = move(...each)
        if (animation) playing.push(animation)
      }
      void Promise.allSettled(playing.map((animation) => animation.finished)).then(end)
    })

    // Drawn for this size and this tab: anything else and it goes to its end.
    const hidden = () => document.visibilityState !== 'visible' && end()
    window.addEventListener('resize', end)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      over = true
      window.removeEventListener('resize', end)
      document.removeEventListener('visibilitychange', hidden)
      playing.forEach((animation) => animation.cancel())
    }
  })

  return null
}
