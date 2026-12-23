'use client'

import { useCallback, useEffect } from 'react'
import type { Snapshot } from '@/match/model'
import type { MatchStore } from '@/store/store'
import { Board } from '@/table/board'
import type { Said } from '@/ui/message'
import { useAfterRound } from './after-round'
import { Bar } from './bar'
import { exportNote } from './export-note'
import { useShare, useShareNews } from './use-share'

/** Where the match is edited and the application is set: the bar, and under it the board. */
export function TableWindow({
  store,
  shown,
  coming,
  onRound,
  onNewMatch,
  onEnd,
  onReopen,
  onExport,
  onImport,
  say,
}: {
  store: MatchStore
  /** It is the window in view. */
  shown: boolean
  /** It is on the screen on its way into view: what it will show is put in place already. */
  coming: boolean
  /** Shows the Scoreboard after a round: with what it showed before, and what settles the round. */
  onRound: (before: Snapshot, settle: () => void) => void
  onNewMatch: (samePlayers: boolean, byKeyboard: boolean) => void
  onEnd: () => void
  onReopen: () => void
  onExport: () => void
  /** Opens the file chooser. */
  onImport: () => void
  say: (said: Said) => void
}) {
  const share = useShare(store)
  const words = useShareNews(share.state)
  const [afterRound, setAfterRound] = useAfterRound()

  // Ctrl or Cmd with Z takes back the last change.
  useEffect(() => {
    if (!shown) return
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return
      if (event.key.toLowerCase() !== 'z') return
      // A value that is being typed has the browser's own.
      if ((event.target as Element).closest?.('[data-typing]')) return
      event.preventDefault()
      store.undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [shown, store])

  const copy = useCallback(
    async (link: string) => {
      try {
        await navigator.clipboard.writeText(link)
        say({ text: 'Link copied.' })
      } catch {
        say({ text: 'The link could not be copied. Select it and copy it by hand.', failed: true })
      }
    },
    [say],
  )

  return (
    <>
      <main className="station" aria-label="Table">
        <Bar
          store={store}
          say={say}
          share={{ state: share.state, onStart: share.start, onStop: share.stop, onCopy: copy }}
          afterRound={afterRound}
          onAfterRound={setAfterRound}
          onNewMatch={onNewMatch}
          onEnd={onEnd}
          onReopen={onReopen}
          onExport={onExport}
          onImport={onImport}
          exportNote={exportNote()}
        />
        <Board store={store} shown={shown} coming={coming} onRound={afterRound ? onRound : undefined} say={say} />
      </main>
      {/* Heard with its card closed too. */}
      <p data-testid="share-announcement" role="status" className="sr-only">
        {words}
      </p>
    </>
  )
}
