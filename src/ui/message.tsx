'use client'

import { X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useLeaving } from '@/motion/leave'
import { IconButton } from './button'

export type Said = {
  text: string
  failed?: boolean
  /** What can be done about it, as taking back what was removed. */
  action?: { label: string; run: () => void }
}

const SHOWN_MS = 5000

/**
 * A block at the bottom left: what succeeded leaves by itself, what failed stays until it is
 * dismissed. It is a popover, so that it lies above an open card too.
 */
export function Message({ message, onDismiss }: { message: Said | null; onDismiss: () => void }) {
  const block = useRef<HTMLDivElement>(null)
  // It stays for as long as it takes to slide out.
  const { shown, leaving } = useLeaving(message, block)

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
      {shown && (
        <div
          ref={block}
          popover="manual"
          className="message on-ink"
          data-failed={shown.failed}
          data-leaving={leaving || undefined}
          // What is on its way out is said no more.
          aria-hidden={leaving || undefined}
        >
          <p>{shown.text}</p>
          {shown.action && (
            <button
              type="button"
              className="message-action"
              onClick={() => {
                shown.action!.run()
                onDismiss()
              }}
            >
              {shown.action.label}
            </button>
          )}
          {shown.failed && (
            <IconButton label="Dismiss" nudge="left" onClick={onDismiss}>
              <X aria-hidden size={20} />
            </IconButton>
          )}
        </div>
      )}
    </div>
  )
}
