'use client'

import { useEffect, useSyncExternalStore } from 'react'

export type Engine = typeof import('./engine')

let engine: Engine | null = null
let loading: Promise<void> | null = null
const listeners = new Set<() => void>()

/** GSAP and all that runs on it are a chunk of their own, which the first paint does not wait for. */
function load() {
  loading ??= import('./engine').then(
    (arrived) => {
      engine = arrived
      listeners.forEach((listener) => listener())
    },
    // Without it the panels change without motion, and the next view asks again.
    () => void (loading = null),
  )
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/**
 * The motion, or null until it has arrived. It is fetched when the browser is idle, or at once when
 * a view asks for it (`now`).
 */
export function useMotion(now = false): Engine | null {
  useEffect(() => {
    // A browser without media queries has no motion to play either.
    if (engine || !window.matchMedia) return
    if (now) return load()
    if (window.requestIdleCallback) {
      const idle = window.requestIdleCallback(load, { timeout: 3000 })
      return () => window.cancelIdleCallback(idle)
    }
    const later = setTimeout(load, 1000)
    return () => clearTimeout(later)
  }, [now])
  return useSyncExternalStore(
    subscribe,
    () => engine,
    () => null,
  )
}
