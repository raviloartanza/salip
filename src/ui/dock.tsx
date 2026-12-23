'use client'

// The block at the bottom centre: the toggle of the application, and the block of the shared page in
// its form (DESIGN.md, The toggle).
import { Maximize2, Minimize2 } from 'lucide-react'
import Image from 'next/image'
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react'

const RESTS_AFTER_MS = 3000

/** Said when a dock draws together, which the cursor leaves at. */
export const DRAWN_TOGETHER = 'salip:drawn-together'

/** Held open by the keyboard: a control of it shows its focus ring. */
function held(dock: Element | null) {
  try {
    return !!dock?.querySelector(':focus-visible')
  } catch {
    // A browser, or a test's, without that selector.
    return false
  }
}

/**
 * Whether the dock has drawn together: after 3 seconds without a key or a movement of the pointer,
 * where it may at all. A touch opens it only on what is left of it, as nothing on the Scoreboard
 * answers a finger.
 */
function useRest(dock: { current: HTMLElement | null }, may: boolean) {
  const [resting, setResting] = useState(false)

  // Counted also while it may not rest, so that the sign that lets it has just been seen.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const count = () => {
      clearTimeout(timer)
      timer = setTimeout(() => !held(dock.current) && setResting(true), RESTS_AFTER_MS)
    }
    const stir = () => {
      setResting(false)
      count()
    }
    const moved = (event: PointerEvent) =>
      // A finger counts where it drags on the block itself.
      (event.pointerType !== 'touch' || dock.current?.contains(event.target as Node)) && stir()
    const pressed = (event: PointerEvent) => {
      if (dock.current?.contains(event.target as Node)) stir()
    }
    const focused = (event: FocusEvent) => {
      if (dock.current?.contains(event.target as Node)) stir()
    }
    document.addEventListener('pointermove', moved, true)
    document.addEventListener('pointerdown', pressed, true)
    // And counts again from where it is lifted.
    document.addEventListener('pointerup', pressed, true)
    document.addEventListener('keydown', stir, true)
    document.addEventListener('focusin', focused, true)
    // One that was held open counts again once the focus has left.
    document.addEventListener('focusout', count, true)
    count()
    return () => {
      clearTimeout(timer)
      document.removeEventListener('pointermove', moved, true)
      document.removeEventListener('pointerdown', pressed, true)
      document.removeEventListener('pointerup', pressed, true)
      document.removeEventListener('keydown', stir, true)
      document.removeEventListener('focusin', focused, true)
      document.removeEventListener('focusout', count, true)
    }
  }, [dock])

  const rests = may && resting
  useEffect(() => {
    if (rests) window.dispatchEvent(new Event(DRAWN_TOGETHER))
  }, [rests])
  return rests
}

/** One ink block at the bottom centre, and what stands beside it. */
export function Dock({
  rests,
  onPress,
  beside,
  children,
}: {
  /** It may draw together into the logo. */
  rests: boolean
  /** A button or a link of the block was pressed. */
  onPress?: () => void
  beside?: ReactNode
  children: ReactNode
}) {
  const dock = useRef<HTMLDivElement>(null)
  const resting = useRest(dock, rests)

  return (
    <div ref={dock} className="dock" data-rest={resting || undefined}>
      <div
        className="dock-block on-ink"
        onClick={(event) => (event.target as Element).closest('button, a') && onPress?.()}
      >
        {children}
      </div>
      {beside && <div className="dock-beside on-ink">{beside}</div>}
    </div>
  )
}

/**
 * The logo in the middle of a dock. The block is ink, so it takes the other one of the two. Each
 * turn is half of a full one.
 */
export function DockLogo({ turns }: { turns?: number }) {
  return (
    <span
      className="dock-logo"
      style={turns === undefined ? undefined : ({ '--turns': turns } as CSSProperties)}
    >
      <Image
        src="/logo/salip_white.svg"
        alt=""
        width={20}
        height={20}
        loading="eager"
        className="dark:hidden"
      />
      <Image
        src="/logo/salip_black.svg"
        alt=""
        width={20}
        height={20}
        loading="eager"
        className="hidden dark:block"
      />
    </span>
  )
}

/** One button for the way into the full screen and out of it. */
export function FullscreenButton({
  on,
  onEnter,
  onExit,
}: {
  on: boolean
  onEnter: () => void
  onExit: () => void
}) {
  const Icon = on ? Minimize2 : Maximize2
  return (
    <button
      type="button"
      className="dock-button"
      data-full={on || undefined}
      aria-label={on ? 'Exit fullscreen' : 'Fullscreen'}
      onClick={on ? onExit : onEnter}
    >
      <Icon aria-hidden size={20} />
    </button>
  )
}
