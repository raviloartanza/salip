'use client'

import { useEffect } from 'react'

/**
 * Keeps the screen from going to sleep for as long as what uses it is on the page (PRD, FR-24). The
 * browser takes the lock back whenever the page is hidden, so it is asked for again when the page is
 * visible. A device may refuse it, on a low battery for one, and nothing is said of that.
 */
export function useWakeLock() {
  useEffect(() => {
    const { wakeLock } = navigator
    if (!wakeLock) return
    let lock: WakeLockSentinel | null = null
    let asking = false
    let gone = false

    async function ask() {
      if (document.visibilityState !== 'visible' || asking || (lock && !lock.released)) return
      asking = true
      try {
        lock = await wakeLock.request('screen')
        // It came after the view had gone.
        if (gone) await lock.release()
      } catch {
        // Refused: the screen keeps its own time.
      }
      asking = false
    }

    document.addEventListener('visibilitychange', ask)
    void ask()
    return () => {
      gone = true
      document.removeEventListener('visibilitychange', ask)
      if (lock && !lock.released) void lock.release().catch(() => {})
    }
  }, [])
}
