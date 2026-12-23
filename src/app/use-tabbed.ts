'use client'

import { useSyncExternalStore } from 'react'

/** Below the laptop's width: the stylesheet's `lg`. */
const NARROW = '(width < 64rem)'

function subscribe(listener: () => void) {
  const query = window.matchMedia?.(NARROW)
  query?.addEventListener?.('change', listener)
  return () => query?.removeEventListener?.('change', listener)
}

/** Whether the Table window opens its panels one at a time, by tabs, as on a tablet and a phone. */
export const useTabbed = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => !!window.matchMedia?.(NARROW).matches,
    () => false,
  )
