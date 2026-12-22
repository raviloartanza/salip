'use client'

import { startTransition, useEffect, useState, useSyncExternalStore } from 'react'
import { CHANNEL_NAME, createStore, type MatchStore, newId, type StoreState } from './store'

/** A browser that blocks storage throws on the word itself. */
const blocked = {
  getItem: () => null,
  setItem: () => {
    throw new Error('Storage is blocked')
  },
  removeItem: () => {},
} as unknown as Storage

function open(): MatchStore {
  let storage = blocked
  try {
    storage = window.localStorage
  } catch {
    // The match then lives as long as the page, and the interface says so.
  }
  const channel = 'BroadcastChannel' in window ? new BroadcastChannel(CHANNEL_NAME) : null
  return createStore({ storage, channel, newId })
}

let made = 0
/**
 * A first visit that keeps nothing: what the server draws, and what the browser draws while it takes
 * the page over. Its identifiers are fixed, so that both draw the same.
 */
const firstVisit = createStore({
  storage: blocked,
  channel: null,
  newId: () => `preview-${++made}`,
})

let store: MatchStore | undefined

/** The one store of this page, or a preview of a first visit until the browser has taken over. */
export function useStore(): { store: MatchStore; preview: boolean } {
  const [current, setCurrent] = useState(firstVisit)
  // A transition, so that drawing the match of this browser does not block it in one long task.
  useEffect(() => startTransition(() => setCurrent((store ??= open()))), [])
  return { store: current, preview: current === firstVisit }
}

export const useStoreState = ({ subscribe, getState }: MatchStore): StoreState =>
  useSyncExternalStore(subscribe, getState, getState)
