'use client'

import { X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { IconButton } from './button'

export type Said = { text: string; failed?: boolean }

const SHOWN_MS = 5000

/**
 * A block at the bottom left: what succeeded leaves by itself, what failed stays until it is dismissed. It
 * is a popover, so that it lies above an open panel too.
 */
export function Message({ message, onDismiss }: { message: Said | null; onDismiss: () => void }) {
  const block = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!message) return
    const element = block.current!
    // A browser without popovers shows it where it stands.
    if (element.showPopover && !element.matches(':popover-open')) element.showPopover()
    if (message.failed) return
    const timer = setTimeout(onDismiss, SHOWN_MS)
    return () => clearTimeout(timer)
  }, [message, onDismiss])

  return (
    // There before there is anything to say, or the first message would not be announced. Out of
    // the flow, so that it takes no room where it stands.
    <div role="status" className="absolute">
      {message && (
        <div ref={block} popover="manual" className="message on-ink" data-failed={message.failed}>
          <p>{message.text}</p>
          {message.failed && (
            <IconButton label="Dismiss" onClick={onDismiss}>
              <X aria-hidden size={20} />
            </IconButton>
          )}
        </div>
      )}
    </div>
  )
}
