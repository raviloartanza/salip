'use client'

// Figures roll (DESIGN.md, Motion): a digit leaves upwards when the number grows and downwards when
// it falls, each digit on its own, the last one first. The stylesheet moves them.
import { type CSSProperties, type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { formatScore } from '@/match/standings'
import { rollCells } from './text'

/** Whether there is anyone to see a roll. Without motion the stylesheet fades it instead. */
const seen = () => !!window.matchMedia && document.visibilityState === 'visible'

/**
 * What lies over `value` while it rolls from the figure before, and nothing once it has. `onEnd`
 * ends it early, as when something is typed where it lies.
 */
export function useRoll(value: number) {
  const [state, setState] = useState({ value, from: null as number | null, turn: 0 })
  if (state.value !== value) {
    setState({ value, from: seen() ? state.value : null, turn: state.turn + 1 })
  }
  const over = useRef<HTMLSpanElement>(null)
  const { from, turn } = state
  const end = () => setState((now) => (now.from === null ? now : { ...now, from: null }))

  useLayoutEffect(() => {
    if (from === null) return
    let live = true
    const running = over.current?.getAnimations?.({ subtree: true }) ?? []
    Promise.allSettled(running.map((animation) => animation.finished)).then(
      () => live && setState((now) => ({ ...now, from: null })),
    )
    return () => {
      live = false
    }
  }, [from, turn])

  const figures = from !== null && (
    <span
      // A roll that another follows is drawn anew, from where that one starts.
      key={turn}
      ref={over}
      aria-hidden
      className="figure-over"
      data-roll={value > from ? 'up' : 'down'}
    >
      {rollCells(formatScore(from), formatScore(value)).map((cell, i) => (
        <span key={i} className="roll-cell">
          <span
            className={cell.order === null ? 'roll-strip' : 'roll-strip rolling'}
            style={{ '--l': cell.order ?? 0 } as CSSProperties}
          >
            {/* A place without a figure holds a space of no width, so its line keeps its height. */}
            <span data-ch={cell.from || '\u200b'} />
            {cell.order !== null && <span className="roll-next" data-ch={cell.to || '\u200b'} />}
          </span>
        </span>
      ))}
    </span>
  )
  return { figures, rolling: from !== null, end }
}

/** A figure that rolls to its new value. `children` is the figure as it is said. */
export function Figure({ value, children }: { value: number; children: ReactNode }) {
  const { figures, rolling } = useRoll(value)
  return (
    <span className="figure" data-rolling={rolling || undefined}>
      <span className="figure-said">{children}</span>
      {figures}
    </span>
  )
}
