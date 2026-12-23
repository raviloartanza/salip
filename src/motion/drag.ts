'use client'

// The hand on a toggle or a choice (DESIGN.md, The toggle and Interface Components): a drag along
// a level track, of which a press stays a press.
import {
  type DragEvent as ReactDragEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  useRef,
} from 'react'

/** The pointer goes this far sideways before a press is a drag. */
const BEGINS_AT = 6
/** Let go at more than this, in px per ms, it goes on the way it was thrown. */
const THROWN = 0.5
/** The speed is that of the last of the way: a pointer that rested before was not thrown. */
const RECENT_MS = 100

/**
 * The place, counted from 0 to `last`, that what is dragged falls to when it is let go `at` there,
 * going at `speed` px per ms: the nearer one, or the next one the way it was thrown.
 */
export function fallTo(at: number, speed: number, last: number): number {
  const to =
    speed > THROWN ? Math.floor(at) + 1 : speed < -THROWN ? Math.ceil(at) - 1 : Math.round(at)
  return Math.min(last, Math.max(0, to))
}

export type Drag = {
  /** Whether one may begin now. */
  may?: () => boolean
  start: () => void
  /** How far the pointer is from where it went down, in px, to the right positive. */
  move: (dx: number) => void
  /** Let go there, at `speed` px per ms. Both are 0 where the drag is given up. */
  end: (dx: number, speed: number) => void
}

type Held = {
  id: number
  x: number
  y: number
  dragging: boolean
  /** Where the pointer was, and when, over the last of its way. */
  way: { x: number; time: number }[]
}

/** The handlers of what can be dragged. */
export function useDrag(drag: Drag) {
  const held = useRef<Held | null>(null)
  const taken = useRef(false)

  const note = (now: Held, event: ReactPointerEvent) => {
    now.way.push({ x: event.clientX, time: event.timeStamp })
    while (now.way.length > 1 && event.timeStamp - now.way[0].time > RECENT_MS) now.way.shift()
  }

  return {
    // The browser carries off a picture that is dragged, the logo among them, and the pointer too.
    onDragStart(event: ReactDragEvent) {
      event.preventDefault()
    },
    onPointerDown(event: ReactPointerEvent) {
      taken.current = false
      if (event.button !== 0 || !event.isPrimary) return
      const { pointerId: id, clientX: x, clientY: y } = event
      held.current = { id, x, y, dragging: false, way: [{ x, time: event.timeStamp }] }
    },
    onPointerMove(event: ReactPointerEvent) {
      const now = held.current
      if (!now || event.pointerId !== now.id) return
      const dx = event.clientX - now.x
      if (!now.dragging) {
        // Up or down is the page's, or nothing's.
        if (Math.abs(event.clientY - now.y) > Math.max(BEGINS_AT, Math.abs(dx))) {
          held.current = null
          return
        }
        if (Math.abs(dx) < BEGINS_AT || drag.may?.() === false) return
        now.dragging = true
        // Its own from here on, wherever it goes.
        event.currentTarget.setPointerCapture?.(now.id)
        drag.start()
      }
      note(now, event)
      drag.move(dx)
    },
    onPointerUp(event: ReactPointerEvent) {
      const now = held.current
      if (!now || event.pointerId !== now.id) return
      held.current = null
      if (!now.dragging) return
      taken.current = true
      note(now, event)
      const [first, last] = [now.way[0], now.way.at(-1)!]
      const speed = last.time > first.time ? (last.x - first.x) / (last.time - first.time) : 0
      drag.end(event.clientX - now.x, speed)
    },
    onPointerCancel(event: ReactPointerEvent) {
      const now = held.current
      if (!now || event.pointerId !== now.id) return
      held.current = null
      if (now.dragging) drag.end(0, 0)
    },
    onClickCapture(event: ReactMouseEvent) {
      if (!taken.current) return
      taken.current = false
      event.preventDefault()
      event.stopPropagation()
    },
  }
}

/**
 * The block of a choice under the hand: the stylesheet draws the track where `--at` says, in places
 * counted from 0, and what the block is let go over is chosen.
 */
export function useSlide(
  trackRef: RefObject<HTMLElement | null>,
  /** One place wide. */
  blockRef: RefObject<HTMLElement | null>,
  chosen: number,
  count: number,
  choose: (place: number) => void,
) {
  const unit = useRef(1)
  const placeAt = (dx: number) =>
    Math.min(count - 1, Math.max(0, chosen + dx / unit.current))
  return useDrag({
    may: () => !trackRef.current!.closest('fieldset:disabled'),
    start() {
      unit.current = blockRef.current!.offsetWidth
      trackRef.current!.dataset.dragged = ''
    },
    move(dx) {
      trackRef.current!.style.setProperty('--at', String(placeAt(dx)))
    },
    end(dx, speed) {
      const place = fallTo(placeAt(dx), speed, count - 1)
      delete trackRef.current!.dataset.dragged
      trackRef.current!.style.removeProperty('--at')
      if (place !== chosen) choose(place)
    },
  })
}
