// How a match ends and the next one begins, from the application's controls (PRD, FR-15 to FR-17).
import { useCallback, useEffect, useState } from 'react'
import { endMatch, hasScore, newMatch } from '@/match/match'
import type { Memory } from '@/scoreboard/memory'
import { type MatchStore, newId } from '@/store/store'
import type { Question } from '@/ui/confirm-dialog'
import { afterPaint } from './after-paint'

/** A browser that gives a button no focus on a click leaves it where the typing is. */
function leaveField() {
  const focused = document.activeElement
  if (focused instanceof HTMLInputElement) focused.blur()
}

export function useMatchEnd(store: MatchStore, memory: Memory, showScoreboard: () => void) {
  const [question, setQuestion] = useState<Question | null>(null)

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

  const askToEnd = useCallback(() => {
    // Whatever is still being typed settles first.
    leaveField()
    store.settle()
    setQuestion({
      sentence: 'End the match? Scores are locked, and you can reopen it.',
      keep: 'Keep playing',
      action: 'End match',
      act: () =>
        afterPaint(() => {
          store.change(endMatch)
          showScoreboard()
        }),
    })
  }, [store, showScoreboard])

  const askForNew = useCallback(() => {
    leaveField()
    store.settle()
    const lost = hasScore(store.getState().match) ? 'The scores' : 'The name and players'
    const start = (order: string[] | null) =>
      afterPaint(() => store.change((now) => newMatch(now, newId, order)))
    setQuestion({
      sentence: `Start a new match? ${lost} of this one are lost.`,
      action: 'Same players',
      // In the order in which they stand on the Table.
      act: () => start(store.getState().snapshot.standings.map((row) => row.id)),
      other: { action: 'Empty match', act: () => start(null) },
    })
  }, [store])

  const close = useCallback(() => setQuestion(null), [])

  return { question, close, askToEnd, askForNew }
}
