// The chosen panel is in the address, so that a reload and the back button keep it.
import { useSyncExternalStore } from 'react'
import { type Panel, panelOf, SCOREBOARD_HASH } from './panel'

/** `pushState` tells nobody, so the switch says so itself. */
const SWITCHED = 'salip:panel'
const EVENTS = ['popstate', 'hashchange', SWITCHED]

function subscribe(listener: () => void) {
  EVENTS.forEach((event) => window.addEventListener(event, listener))
  return () => EVENTS.forEach((event) => window.removeEventListener(event, listener))
}

function choose(panel: Panel) {
  if (panel === panelOf(location.hash)) return
  const { pathname, search } = location
  history.pushState(null, '', panel === 'table' ? pathname + search : SCOREBOARD_HASH)
  window.dispatchEvent(new Event(SWITCHED))
}

/** The server cannot see the address's hash, and draws the Table. */
export function usePanel(): [Panel, (panel: Panel) => void] {
  const panel = useSyncExternalStore(
    subscribe,
    () => panelOf(location.hash),
    () => 'table' as const,
  )
  return [panel, choose]
}
