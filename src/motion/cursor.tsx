'use client'

// The cursor (DESIGN.md, The cursor): a "+" that says by its form what can be done where it is. It
// is on the pointer with every movement, without easing; only its form moves, by CSS.
import { useEffect, useRef } from 'react'
import { WIDEN } from './widen'

export type Form = 'rest' | 'link' | 'text' | 'off'

const CONTROLS =
  'button, a[href], input, textarea, select, summary, label[for], [role="button"], [popovertarget], [aria-disabled="true"]'
const TYPED = ['text', 'number', 'search', 'email', 'url', 'tel', 'password']

/** What can be done with `target`, or with what it lies in. */
export function formOf(target: Element): Form {
  const control = target.closest(CONTROLS)
  if (!control) return 'rest'
  if (control.matches(':disabled, [aria-disabled="true"]')) return 'off'
  const typed =
    control instanceof HTMLTextAreaElement ||
    (control instanceof HTMLInputElement && TYPED.includes(control.type))
  if (!typed) return 'link'
  return (control as HTMLInputElement).readOnly ? 'rest' : 'text'
}

/** Where the page is painted in the accent, and where in the 30. Elsewhere it is the field. */
const ACCENT =
  '.main-button:not(:disabled), [aria-current], [aria-selected="true"], .choice input:checked:not(:disabled), .rank-cell[data-lead], .column[data-lead]'
const INK = '.on-ink, .bg-ink'

/** A modal dialog takes the pointer all over the screen; its box is only a part of it. */
function beside(target: Element, x: number, y: number) {
  if (!(target instanceof HTMLDialogElement)) return false
  const box = target.getBoundingClientRect()
  return x < box.left || x > box.right || y < box.top || y > box.bottom
}

function groundOf(target: Element, x: number, y: number) {
  if (beside(target, x, y)) return 'field'
  const ground = target.closest(`${ACCENT}, ${INK}`)
  return ground ? (ground.matches(ACCENT) ? 'accent' : 'ink') : 'field'
}

export function Cursor() {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const cursor = ref.current!
    const page = document.documentElement
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)')
    const forced = window.matchMedia('(forced-colors: active)')
    let over: Element | null = null
    let [x, y] = [0, 0]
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
      // The system's cursor is away only while this one is there (globals.css).
      page.toggleAttribute('data-cursor', on)
      if (on) raise()
      else cursor.removeAttribute('data-pressed')
    }
    const read = () => {
      if (!over?.isConnected) return
      cursor.dataset.form = formOf(over)
      cursor.dataset.ground = groundOf(over, x, y)
    }

    const at = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || !fine.matches || forced.matches) return run(false)
      ;[x, y] = [event.clientX, event.clientY]
      cursor.style.transform = `translate3d(${x}px,${y}px,0)`
      over = event.target as Element
      read()
      run(true)
    }
    const down = (event: PointerEvent) => {
      at(event)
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
    const away = () => run(false)
    const opened = (event: Event) => event.target !== cursor && raise()
    const widen = (event: Event) => {
      const px = (event as CustomEvent<number>).detail
      cursor.style.setProperty('--widen', `${px}px`)
      cursor.toggleAttribute('data-widened', px > 0)
    }

    const listeners = [
      ['pointermove', at],
      ['pointerover', at],
      ['pointerdown', down],
      ['pointerup', up],
      ['pointercancel', up],
      ['pointerout', out],
      ['dragstart', away],
      ['toggle', opened],
    ] as [string, EventListener][]
    for (const [type, heard] of listeners) document.addEventListener(type, heard, true)
    window.addEventListener(WIDEN, widen)
    // A modal dialog tells of its opening by its attribute alone.
    const dialogs = new MutationObserver(raise)
    dialogs.observe(document.body, { subtree: true, attributeFilter: ['open'] })
    return () => {
      for (const [type, heard] of listeners) document.removeEventListener(type, heard, true)
      window.removeEventListener(WIDEN, widen)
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
