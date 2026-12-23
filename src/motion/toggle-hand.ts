'use client'

// The toggle under the hand (DESIGN.md, The toggle): before a press its accent block reaches
// towards the word that is neared, and dragged, the block, the logo, and the window follow step by
// step. The stylesheet draws both, from what is written here.
import {
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  useCallback,
  useEffect,
  useRef,
} from 'react'
import { fallTo, useDrag } from './drag'

/** A pointer this far from a word, in px, is not yet near it. */
const NEAR = 64

export type Grip = {
  /** A drag towards the other window has begun. */
  start: () => void
  /** How much of the way there it has come: 0 to 1. */
  move: (at: number) => void
  /** Let go: over to the other window, or back. */
  end: (taken: boolean) => void
}

/** The word that is not under the accent block. */
const other = (nav: HTMLElement) =>
  nav.querySelector<HTMLElement>('.dock-word:not([aria-current])')!

const within = (at: number) => Math.min(1, Math.max(0, at))

/** The handlers of the toggle at `navRef`, whose window in view is the Table where `table`. */
export function useToggleHand(navRef: RefObject<HTMLElement | null>, table: boolean, grip: Grip) {
  const drag = useRef({ from: 0, unit: 1 })

  /** How far the block stretches towards the other word: 0 to 1. */
  const reach = useCallback(
    (by: number) => {
      navRef.current?.style.setProperty('--reach', String(by))
      navRef.current?.toggleAttribute('data-near', by > 0)
    },
    [navRef],
  )

  useEffect(() => {
    const near = (event: PointerEvent) => {
      const element = navRef.current
      if (!element || event.pointerType === 'touch') return
      // Dragged, or drawn together into the logo, it reaches for nothing.
      if (element.dataset.dragged !== undefined || element.closest('[data-rest]')) return reach(0)
      const box = other(element).getBoundingClientRect()
      const away = Math.hypot(
        Math.max(box.left - event.clientX, 0, event.clientX - box.right),
        Math.max(box.top - event.clientY, 0, event.clientY - box.bottom),
      )
      reach(within(1 - away / NEAR))
    }
    const left = () => reach(0)
    document.addEventListener('pointermove', near, true)
    document.documentElement.addEventListener('pointerleave', left)
    return () => {
      document.removeEventListener('pointermove', near, true)
      document.documentElement.removeEventListener('pointerleave', left)
    }
  }, [navRef, reach])

  const placeAt = (dx: number) => within(drag.current.from + dx / drag.current.unit)

  const handlers = useDrag({
    start() {
      const element = navRef.current!
      const width = (part: string) => element.querySelector<HTMLElement>(part)!.offsetWidth
      // From one word to the other, over the logo.
      drag.current = { from: table ? 1 : 0, unit: width('.dock-word') + width('.dock-logo') }
      reach(0)
      element.dataset.dragged = ''
      element.style.setProperty('--at', String(drag.current.from))
      grip.start()
    },
    move(dx) {
      const at = placeAt(dx)
      navRef.current!.style.setProperty('--at', String(at))
      grip.move(Math.abs(at - drag.current.from))
    },
    end(dx, speed) {
      const at = placeAt(dx)
      delete navRef.current!.dataset.dragged
      navRef.current!.style.removeProperty('--at')
      grip.end(fallTo(at, speed, 1) !== drag.current.from)
    },
  })

  /** A finger that rests on the other word is answered as a pointer that comes near. */
  const rests = (event: ReactPointerEvent, by: number) => {
    if (event.pointerType === 'touch') reach(by)
  }

  return {
    ...handlers,
    onPointerDown(event: ReactPointerEvent) {
      rests(event, other(navRef.current!).contains(event.target as Node) ? 1 : 0)
      handlers.onPointerDown(event)
    },
    onPointerUp(event: ReactPointerEvent) {
      rests(event, 0)
      handlers.onPointerUp(event)
    },
    onPointerCancel(event: ReactPointerEvent) {
      rests(event, 0)
      handlers.onPointerCancel(event)
    },
    onClickCapture(event: ReactMouseEvent) {
      reach(0)
      handlers.onClickCapture(event)
    },
  }
}
