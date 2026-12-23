'use client'

import { type ReactNode, type RefObject, useEffect, useRef } from 'react'
import { useLeaving } from '@/motion/leave'

/**
 * What a part of the bar opens, and what asks before a match ends. It lies over the board, by what
 * opened it, and is closed by a press beside it, by Escape, or by its opener.
 */
export function Card({
  open,
  onClose,
  label,
  opener,
  className,
  children,
}: {
  open: boolean
  onClose: () => void
  label: string
  opener: RefObject<HTMLElement | null>
  className?: string
  children: ReactNode
}) {
  const card = useRef<HTMLDivElement>(null)
  // It stays for as long as it takes to fold back.
  const { shown, leaving } = useLeaving(open ? true : null, card)

  useEffect(() => {
    if (!open) return
    const beside = (event: Event) => {
      const at = event.target as Node
      if (!card.current?.contains(at) && !opener.current?.contains(at)) onClose()
    }
    const escape = (event: KeyboardEvent) => {
      // A field that takes its own edit back says so, and the card stays.
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      opener.current?.focus()
      onClose()
    }
    document.addEventListener('pointerdown', beside, true)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', beside, true)
      document.removeEventListener('keydown', escape)
    }
  }, [open, onClose, opener])

  // What was pressed goes with the card: the focus goes back to where it came from.
  useEffect(() => {
    if (!open && card.current?.contains(document.activeElement)) {
      opener.current?.focus({ preventScroll: true })
    }
  }, [open, opener])

  if (!shown) return null
  return (
    <div
      ref={card}
      role="dialog"
      aria-label={label}
      className={className ? `card ${className}` : 'card'}
      data-leaving={leaving || undefined}
      aria-hidden={leaving || undefined}
      inert={leaving}
    >
      {children}
    </div>
  )
}
