// How a match ends and another takes its place, from the application's controls (PRD, FR-15 to
// FR-17 and FR-19). Only the end asks first, where it was pressed: Undo takes back the others.
import { type RefObject, useCallback, useEffect } from 'react'
import { flushSync } from 'react-dom'
import { endMatch, newMatch, reopenMatch } from '@/match/match'
import type { Match } from '@/match/model'
import type { Memory } from '@/scoreboard/memory'
import { type MatchStore, newId } from '@/store/store'
import type { Said } from '@/ui/message'
import { afterPaint } from './after-paint'

/** A browser that gives a button no focus on a click leaves it where the typing is. */
export function leaveField() {
  const focused = document.activeElement
  if (focused instanceof HTMLInputElement) focused.blur()
}

export function useMatchEnd(
  store: MatchStore,
  memory: Memory,
  showScoreboard: () => void,
  table: RefObject<HTMLElement | null>,
  say: (said: Said) => void,
) {
  // A Scoreboard that comes into view after the end plays the finale, as one that saw it would: it
  // is told what was there just before.
  useEffect(() => {
    let seen = store.getState().snapshot
    return store.subscribe(() => {
      const next = store.getState().snapshot
      if (seen.status === 'live' && next.status === 'ended') memory.set(seen)
      seen = next
    })
  }, [store, memory])

  const end = useCallback(
    () =>
      afterPaint(() => {
        store.change(endMatch)
        showScoreboard()
      }),
    [store, showScoreboard],
  )

  const replaced = useCallback(
    (text: string) => say({ text, action: { label: 'Undo', run: () => store.undo() } }),
    [store, say],
  )

  /** With the same players, in the order in which they stand, or empty. */
  const start = useCallback(
    (samePlayers: boolean, byKeyboard: boolean) => {
      leaveField()
      store.settle()
      const order = samePlayers ? store.getState().snapshot.standings.map((row) => row.id) : null
      afterPaint(() => {
        // Drawn at once: the field that takes the focus belongs to the new match.
        flushSync(() => store.change((now) => newMatch(now, newId, order)))
        replaced(samePlayers ? 'New match with the same players.' : 'New, empty match.')
        // What was pressed may have gone with the old match. A finger gets no keyboard opened.
        if (!byKeyboard) return
        const next = samePlayers ? 'tbody input[data-round="1"]' : '[data-name]'
        table.current?.querySelector<HTMLInputElement>(next)?.focus()
      })
    },
    [store, table, replaced],
  )

  /** `imported` has been read and checked whole. */
  const replace = useCallback(
    (imported: Match) => {
      leaveField()
      store.settle()
      store.change(() => imported)
      replaced('The match in the file replaced this one.')
    },
    [store, replaced],
  )

  const reopen = useCallback(() => afterPaint(() => store.change(reopenMatch)), [store])

  return { end, start, replace, reopen }
}
