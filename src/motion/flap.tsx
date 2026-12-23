'use client'

// Flap (DESIGN.md, Effects): a figure falls over a level hinge in its middle and shows the next one.
// Each figure that changes falls on its own, one after another. The stylesheet moves them.
import { type CSSProperties, type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { rollCells } from './text'

/** Whether there is anyone to see a flap fall. */
const seen = () => !!window.matchMedia && document.visibilityState === 'visible'

/** A place without a figure holds a space of no width, so that its line keeps its height. */
const drawn = (figure: string) => figure || '\u200b'

type Options = {
  /** The text is being written where it stands: nothing falls until it is left. */
  held?: boolean
  /** The whole text falls as one, as the value of a part of the bar does. */
  whole?: boolean
  /** The side the figures are counted from, so that those that stay the same do not fall. */
  set?: 'start' | 'end'
}

/**
 * What lies over `text` while it falls from the one before, and nothing once it has. `box` is the
 * flap whose animations are waited for.
 */
export function useFlap<E extends HTMLElement>(
  text: string,
  { held = false, whole = false, set = 'start' }: Options = {},
) {
  const [state, setState] = useState({ text, from: null as string | null, turn: 0 })
  if (held) {
    if (state.from !== null) setState({ ...state, from: null })
  } else if (state.text !== text) {
    setState({ text, from: seen() ? state.text : null, turn: state.turn + 1 })
  }
  const box = useRef<E>(null)
  const { from, turn } = state

  useLayoutEffect(() => {
    if (from === null) return
    let live = true
    const running = box.current?.getAnimations?.({ subtree: true }) ?? []
    Promise.allSettled(running.map((animation) => animation.finished)).then(
      () => live && setState((now) => ({ ...now, from: null })),
    )
    return () => {
      live = false
    }
  }, [from, turn])

  const falling = from !== null && !held
  let queued = 0
  const figures = falling && (
    // One that another follows is drawn anew, from where that one starts.
    <span key={turn} aria-hidden className="flap-over">
      {(whole ? [{ from, to: text, order: 0 }] : rollCells(from, text, set)).map((cell, i) =>
        cell.order === null ? (
          <span key={i} data-ch={drawn(cell.to)} />
        ) : (
          <span key={i} className="flap-cell" style={{ '--l': queued++ } as CSSProperties}>
            {/* From below: the new top, the old bottom, the old top that falls, the new bottom. */}
            <span className="flap-new-top" data-ch={drawn(cell.to)} />
            <span className="flap-old-bottom" data-ch={drawn(cell.from)} />
            <span className="flap-old-top" data-ch={drawn(cell.from)} />
            <span className="flap-new-bottom" data-ch={drawn(cell.to)} />
          </span>
        ),
      )}
    </span>
  )
  return { box, falling, figures }
}

/** A text that falls to its new value. It is on the page once, as `value` or as `children`. */
export function Flap({
  value,
  children,
  ...options
}: Omit<Options, 'held'> & { value: string; held?: boolean; children?: ReactNode }) {
  const { box, falling, figures } = useFlap<HTMLSpanElement>(value, options)
  return (
    <span ref={box} className="flap" data-falling={falling || undefined}>
      <span className="flap-said">{children ?? value}</span>
      {figures}
    </span>
  )
}
