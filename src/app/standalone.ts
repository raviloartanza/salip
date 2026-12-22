'use client'

// Whether the page was opened from the home screen, without the browser's bars (PRD, FR-25).
import { useSyncExternalStore } from 'react'

const QUERY = '(display-mode: standalone)'

/** The second is how Safari on an iPhone and an iPad says it. */
export const isStandalone = (): boolean =>
  window.matchMedia?.(QUERY).matches === true ||
  (navigator as { standalone?: boolean }).standalone === true

const never = () => () => {}

/** False on the server, which cannot know. */
export const useStandalone = (): boolean => useSyncExternalStore(never, isStandalone, () => false)
