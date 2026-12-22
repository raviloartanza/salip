'use client'

import { useSyncExternalStore } from 'react'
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

let store: MatchStore | undefined
const never = () => () => {}

/** The one store of this page. Null on the server and while the page is being taken over. */
export const useStore = (): MatchStore | null =>
  useSyncExternalStore(
    never,
    () => (store ??= open()),
    () => null,
  )

export const useStoreState = ({ subscribe, getState }: MatchStore): StoreState =>
  useSyncExternalStore(subscribe, getState)
