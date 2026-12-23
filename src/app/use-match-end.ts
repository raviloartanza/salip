// How a match ends and the next one takes its place, from the application's controls (PRD, FR-15
// to FR-17 and FR-19).
import { useCallback, useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { endMatch, hasScore, newMatch, reopenMatch } from '@/match/match'
import type { Match } from '@/match/model'
import type { Memory } from '@/scoreboard/memory'
import { type MatchStore, newId } from '@/store/store'
import type { Question } from '@/ui/confirm-dialog'
import { afterPaint } from './after-paint'

/** `exportFirst` offers to save the match that the answer throws away. */
export type MatchQuestion = Question & { exportFirst?: boolean }

/** A browser that gives a button no focus on a click leaves it where the typing is. */
function leaveField() {
  const focused = document.activeElement
  if (focused instanceof HTMLInputElement) focused.blur()
}

/** What a match that is replaced takes with it. */
const lost = (match: Match) => (hasScore(match) ? 'The scores' : 'The players')

export function useMatchEnd(
  store: MatchStore,
  memory: Memory,
  showScoreboard: () => void,
  showTable: () => void,
  focusName: () => void,
) {
  const [question, setQuestion] = useState<MatchQuestion | null>(null)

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
    const start = (order: string[] | null, byKeyboard: boolean) =>
      afterPaint(() => {
        // Drawn at once: the field that takes the focus belongs to a player of the new match.
        flushSync(() => store.change((now) => newMatch(now, newId, order)))
        showTable()
        // What was pressed may have gone with the old match. A finger gets no keyboard opened.
        if (byKeyboard) focusName()
      })
    setQuestion({
      sentence: `Start a new match? ${lost(store.getState().match)} of this one are lost.`,
      action: 'Same players',
      // In the order in which they stand on the Table.
      act: (byKeyboard) =>
        start(store.getState().snapshot.standings.map((row) => row.id), byKeyboard),
      other: { action: 'Empty match', act: (byKeyboard) => start(null, byKeyboard) },
      exportFirst: true,
    })
  }, [store, showTable, focusName])

  /** `imported` has been read and checked whole. */
  const askToImport = useCallback(
    (imported: Match) => {
      leaveField()
      store.settle()
      setQuestion({
        sentence: `Replace this match with the one in the file? ${lost(store.getState().match)} of this one are lost.`,
        action: 'Replace match',
        act: () =>
          afterPaint(() => {
            store.change(() => imported)
            showTable()
          }),
        exportFirst: true,
      })
    },
    [store, showTable],
  )

  /** Nothing is lost by it, so it asks nothing. */
  const reopen = useCallback(() => afterPaint(() => store.change(reopenMatch)), [store])

  const close = useCallback(() => setQuestion(null), [])

  return { question, close, askToEnd, askForNew, askToImport, reopen }
}
