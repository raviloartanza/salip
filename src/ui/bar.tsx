'use client'

import Image from 'next/image'
import { type CSSProperties, type ReactNode, useEffect, useState } from 'react'

const STAYS_MS = 3000
/** A touch, a key, or a movement of the pointer. */
const SIGNS = ['pointerdown', 'keydown', 'pointermove'] as const

/**
 * The ink block at the bottom centre: the navbar, and the bar of the shared page. One that `leaves`
 * sinks out of the screen when nothing has happened for 3 seconds, and rises at the next sign. The
 * stylesheet keeps it while the keyboard is in it.
 */
export function Bar({
  leaves,
  onPress,
  children,
}: {
  leaves: boolean
  /** A button or a link of the bar was pressed. */
  onPress?: () => void
  children: ReactNode
}) {
  const [quiet, setQuiet] = useState(false)

  // Counted also while it stays, so that the sign that lets it leave has just been seen.
  useEffect(() => {
    let timer = setTimeout(() => setQuiet(true), STAYS_MS)
    const stir = () => {
      setQuiet(false)
      clearTimeout(timer)
      timer = setTimeout(() => setQuiet(true), STAYS_MS)
    }
    SIGNS.forEach((sign) => document.addEventListener(sign, stir, true))
    return () => {
      clearTimeout(timer)
      SIGNS.forEach((sign) => document.removeEventListener(sign, stir, true))
    }
  }, [])

  return (
    <div className="bar-dock" data-away={(leaves && quiet) || undefined}>
      <div
        className="bar on-ink"
        onClick={(event) => (event.target as Element).closest('button, a') && onPress?.()}
      >
        {children}
      </div>
    </div>
  )
}

/**
 * The logo in the middle of a bar. The bar is ink, so it takes the other one of the two. Each turn
 * is half of a full one.
 */
export function BarLogo({ turns }: { turns?: number }) {
  return (
    <span
      className="bar-logo"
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
