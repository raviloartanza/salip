'use client'

// The cursor (DESIGN.md, The cursor): a "+" that turns into a "×" over what can be pressed or typed
// into. It is on the pointer with every movement, without easing; only its form moves, by CSS.
import { useEffect, useRef } from 'react'
import { DRAWN_TOGETHER } from '@/ui/dock'

export type Form = 'plus' | 'cross'

const CONTROLS =
  'button, a[href], input, textarea, select, summary, label[for], [role="button"], [popovertarget], [aria-disabled="true"]'
/** Keys that type nothing by themselves. */
const MODIFIERS = ['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock']

/** What can be done with `target`, or with what it lies in. */
export function formOf(target: Element): Form {
  const control = target.closest(CONTROLS)
  if (!control || control.matches(':disabled, [aria-disabled="true"], input[readonly]'))
    return 'plus'
  return 'cross'
}

export function Cursor() {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const cursor = ref.current!
    const page = document.documentElement
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)')
    const forced = window.matchMedia('(forced-colors: active)')
    let over: Element | null = null
    let frame = 0

    /** To the top of the top layer, over what has been opened since. */
    const raise = () => {
      if (cursor.hidden || !cursor.showPopover) return
      if (cursor.matches(':popover-open')) cursor.hidePopover()
      cursor.showPopover()
    }
    const run = (on: boolean) => {
      if (on !== cursor.hidden) return
      cursor.hidden = !on
      // The system's cursor is away only while this one runs (globals.css).
      page.toggleAttribute('data-cursor', on)
      if (on) raise()
      else cursor.removeAttribute('data-pressed')
    }
    const read = () => {
      if (over?.isConnected) cursor.dataset.form = formOf(over)
    }
    /** Out of sight until the pointer moves again, with the system's cursor kept away too. */
    const leave = () => cursor.setAttribute('data-away', '')

    const at = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || !fine.matches || forced.matches) return run(false)
      cursor.style.transform = `translate3d(${event.clientX}px,${event.clientY}px,0)`
      over = event.target as Element
      read()
      run(true)
    }
    const move = (event: PointerEvent) => {
      cursor.removeAttribute('data-away')
      at(event)
    }
    const down = (event: PointerEvent) => {
      move(event)
      if (!cursor.hidden && event.button === 0) cursor.setAttribute('data-pressed', '')
    }
    const up = () => {
      cursor.removeAttribute('data-pressed')
      // A click may have changed what lies under it: a choice taken, a button now disabled.
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(read)
    }
    const out = (event: PointerEvent) => {
      if (event.relatedTarget === null && event.pointerType === 'mouse') run(false)
    }
    // While something is dragged the pointer is the system's, and no movement is told.
    const dragged = () => run(false)
    const typed = (event: KeyboardEvent) => !MODIFIERS.includes(event.key) && leave()
    const opened = (event: Event) => event.target !== cursor && raise()

    const listeners = [
      ['pointermove', move],
      // What moves under a pointer that stands still is told this way, and is no movement.
      ['pointerover', at],
      ['pointerdown', down],
      ['pointerup', up],
      ['pointercancel', up],
      ['pointerout', out],
      ['dragstart', dragged],
      ['keydown', typed],
      ['toggle', opened],
    ] as [string, EventListener][]
    for (const [type, heard] of listeners) document.addEventListener(type, heard, true)
    window.addEventListener(DRAWN_TOGETHER, leave)
    // A modal dialog tells of its opening by its attribute alone.
    const dialogs = new MutationObserver(raise)
    dialogs.observe(document.body, { subtree: true, attributeFilter: ['open'] })
    return () => {
      for (const [type, heard] of listeners) document.removeEventListener(type, heard, true)
      window.removeEventListener(DRAWN_TOGETHER, leave)
      dialogs.disconnect()
      cancelAnimationFrame(frame)
      run(false)
    }
  }, [])

  return (
    <div ref={ref} className="cursor" popover="manual" aria-hidden="true" hidden>
      {/* Both edges under both arms, so that no edge crosses the point. */}
      <span className="cursor-turn">
        <span className="cursor-edge cursor-level" />
        <span className="cursor-edge cursor-upright" />
        <span className="cursor-arm cursor-level" />
        <span className="cursor-arm cursor-upright" />
      </span>
    </div>
  )
}
