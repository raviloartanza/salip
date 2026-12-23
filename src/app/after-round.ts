'use client'

// "Show the Scoreboard after each round" (PRD, FR-29): on unless this device turned it off.
import { useSyncExternalStore } from 'react'

export const AFTER_ROUND_KEY = 'salip.after-round'

const listeners = new Set<() => void>()
/** The choice of this page, for a browser that keeps nothing. */
let chosen: boolean | undefined

function read(): boolean {
  try {
    return localStorage.getItem(AFTER_ROUND_KEY) !== 'off'
  } catch {
    return chosen ?? true
  }
}

function choose(on: boolean) {
  chosen = on
  try {
    localStorage.setItem(AFTER_ROUND_KEY, on ? 'on' : 'off')
  } catch {
    // The choice then lives as long as the page.
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

export const useAfterRound = () =>
  [useSyncExternalStore(subscribe, read, () => true), choose] as const
