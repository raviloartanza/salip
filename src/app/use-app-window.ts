import { useSyncExternalStore } from 'react'
import { type AppWindow, WINDOW_KEY, windowOf } from './app-window'

/** Storage tells its own tab nothing, so the switch says so itself. */
const SWITCHED = 'salip:window'

/** What was chosen on this page, which holds where storage is blocked or full. */
let chosen: AppWindow | null = null

function subscribe(listener: () => void) {
  window.addEventListener(SWITCHED, listener)
  return () => window.removeEventListener(SWITCHED, listener)
}

function read(): AppWindow {
  if (chosen) return chosen
  try {
    return windowOf(sessionStorage.getItem(WINDOW_KEY))
  } catch {
    return 'scoreboard'
  }
}

function choose(next: AppWindow) {
  chosen = next
  try {
    sessionStorage.setItem(WINDOW_KEY, next)
  } catch {
    // A reload then opens on the Scoreboard.
  }
  window.dispatchEvent(new Event(SWITCHED))
}

/** The server cannot see which window it was, and draws the Scoreboard. */
export function useAppWindow(): [AppWindow, (next: AppWindow) => void] {
  return [useSyncExternalStore(subscribe, read, () => 'scoreboard' as const), choose]
}
