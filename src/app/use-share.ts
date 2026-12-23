'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Snapshot } from '@/match/model'
import { createShare, type Share, type ShareState } from '@/share/operator'
import type { MatchStore } from '@/store/store'

let share: Share | undefined
/**
 * The one share of this page. Making it is what takes a running share up again after a reload, so
 * it is made as soon as the application loads, not when the panel is opened.
 */
const theShare = () => (share ??= createShare())

const OFF: ShareState = { status: 'off' }
const off = () => OFF
const subscribe = (listener: () => void) => theShare().subscribe(listener)
const getState = () => share?.getState() ?? OFF

/**
 * The share of the match in `store`, which every snapshot of the store reaches. `store` is the
 * browser's own: the first visit that stands in for it would be sent as an empty match.
 */
export function useShare(store: MatchStore) {
  const state = useSyncExternalStore(subscribe, getState, off)

  useEffect(() => {
    let sent: Snapshot | undefined
    const send = () => {
      const { snapshot } = store.getState()
      if (snapshot !== sent) theShare().update((sent = snapshot))
    }
    send()
    return store.subscribe(send)
  }, [store])

  return {
    state,
    start: () => void theShare().start(store.getState().snapshot),
    stop: () => theShare().stop(),
  }
}

/** What a screen reader hears when the state of the share changes, its panel in view or not. */
const ANNOUNCED: Partial<Record<ShareState['status'], string>> = {
  live: 'Sharing is live.',
  reconnecting: 'Sharing is reconnecting.',
  stopping: 'Sharing is stopping.',
}

/**
 * What a share says of itself outside its panel: `words` when its state changes, and `note` for as
 * long as it runs, which the tab of its panel carries.
 */
export function useShareNews({ status }: ShareState) {
  const [spoken, setSpoken] = useState({ status, words: '' })
  if (spoken.status !== status) {
    // A share that had said something and is off now has stopped.
    const words = ANNOUNCED[status] ?? (ANNOUNCED[spoken.status] && 'Sharing stopped.')
    setSpoken({ status, words: words ?? '' })
  }
  return { words: spoken.words, note: ANNOUNCED[status], hollow: status !== 'live' }
}
