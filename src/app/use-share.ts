'use client'

import { useEffect, useSyncExternalStore } from 'react'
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
