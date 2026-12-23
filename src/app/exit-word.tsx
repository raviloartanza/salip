'use client'

import { useEffect, useRef } from 'react'

/** The way out of fullscreen and of the clean view, as a word of the navbar. */
export function ExitWord({
  onExit,
  takeFocus,
}: {
  onExit: () => void
  /** The full screen was asked for from a keyboard. */
  takeFocus: boolean
}) {
  const button = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (takeFocus) button.current!.focus()
  }, [takeFocus])

  return (
    <button
      ref={button}
      type="button"
      aria-label="Exit fullscreen"
      onClick={onExit}
      className="bar-word"
    >
      Exit
    </button>
  )
}
