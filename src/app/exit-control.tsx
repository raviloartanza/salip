'use client'

import { Minimize } from 'lucide-react'
import { type RefObject, useEffect, useRef, useState } from 'react'

const SHOWN_MS = 3000

/**
 * The way out of fullscreen and of the clean view (DESIGN.md, The application around them). It comes
 * back for 3 seconds at a tap or a moving pointer, and stays while the keyboard is on it.
 */
export function ExitControl({
  root,
  onExit,
  takeFocus,
}: {
  /** What a tap or the pointer on brings it back. */
  root: RefObject<HTMLElement | null>
  onExit: () => void
  /** The full screen was asked for from a keyboard. */
  takeFocus: boolean
}) {
  const button = useRef<HTMLButtonElement>(null)
  const [shown, setShown] = useState(true)

  useEffect(() => {
    if (takeFocus) button.current!.focus()
  }, [takeFocus])

  useEffect(() => {
    // Not on the window: an iPhone reports a tap on plain content to an element that listens only.
    const element = root.current!
    let timer: ReturnType<typeof setTimeout>
    const show = () => {
      setShown(true)
      clearTimeout(timer)
      timer = setTimeout(() => setShown(false), SHOWN_MS)
    }
    show()
    // A `click` comes when the tap has found what it was for, so this can never be it.
    const events = ['pointermove', 'click'] as const
    events.forEach((event) => element.addEventListener(event, show, true))
    return () => {
      clearTimeout(timer)
      events.forEach((event) => element.removeEventListener(event, show, true))
    }
  }, [root])

  return (
    <button
      ref={button}
      type="button"
      aria-label="Exit fullscreen"
      data-shown={shown || undefined}
      onClick={onExit}
      className="exit-control plain-button lifts caps text-sm"
    >
      <Minimize aria-hidden size={20} />
      Exit
    </button>
  )
}
