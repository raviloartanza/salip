'use client'

import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { describeErrors } from '@/csv/csv'
import { hasScore } from '@/match/match'
import { canPlay } from '@/motion/can-play'
import { BEATS } from '@/motion/timing'
import { tokens } from '@/motion/tokens'
import { useMotion } from '@/motion/use-motion'
import { createMemory } from '@/scoreboard/memory'
import { Scoreboard } from '@/scoreboard/scoreboard'
import type { MatchStore } from '@/store/store'
import { useStore, useStoreState } from '@/store/use-store'
import { Button, MainButton } from '@/ui/button'
import { ConfirmDialog } from '@/ui/confirm-dialog'
import { Message, type Said } from '@/ui/message'
import type { PanelName } from '@/ui/panel'
import type { AppWindow } from './app-window'
import { readMatchFile, saveMatchFile } from './match-file'
import { Navbar } from './navbar'
import { TableWindow } from './table-window'
import { useAppWindow } from './use-app-window'
import { useFullscreen } from './use-fullscreen'
import { useMatchEnd } from './use-match-end'

const SET_ASIDE: Said = {
  text: 'Your last match could not be read, so a new one was started.',
  failed: true,
}

const CSV_FILES =
  '.csv,.tsv,.txt,text/csv,text/comma-separated-values,text/tab-separated-values,text/plain'

/** What the application has to say at the foot of the page, the oldest news last. */
function useNews(store: MatchStore) {
  const setAside = useSyncExternalStore(
    store.subscribe,
    () => store.getState().setAside,
    () => false,
  )
  const [dismissed, setDismissed] = useState(false)
  const [said, say] = useState<Said | null>(null)
  const message = said ?? (setAside && !dismissed ? SET_ASIDE : null)
  const dismiss = useCallback(() => (said ? say(null) : setDismissed(true)), [said])
  return { message, say, dismiss }
}

/**
 * The change of window that is playing: the window that is leaving, while it does. One that the
 * page made by itself, as it takes over from the server's picture, is not one to play.
 */
function useWindowChange(inView: AppWindow, preview: boolean, players: number) {
  const motion = useMotion()
  const [change, setChange] = useState({
    shown: inView,
    preview,
    from: null as AppWindow | null,
    n: 0,
    hold: 0,
  })
  if (change.shown !== inView || change.preview !== preview) {
    const switched = change.shown !== inView && !change.preview
    const plays = switched && !!motion && canPlay()
    setChange({
      shown: inView,
      preview,
      from: plays ? change.shown : null,
      n: change.n + (switched ? 1 : 0),
      // What the columns take to arrive, before which nothing settles on them.
      hold: plays && inView === 'scoreboard' ? tokens().travel + BEATS.window * (players - 1) : 0,
    })
  }
  const done = useCallback(() => setChange((now) => ({ ...now, from: null })), [])
  return { ...change, motion, done }
}

/**
 * The two windows and the navbar. The match lives in this browser, so the server draws a first
 * visit, which takes no input until the match of this browser has taken its place.
 */
export function Application() {
  const { store, preview } = useStore()
  const { match, snapshot } = useStoreState(store)
  const [chosen, choose] = useAppWindow()
  // The server draws the Scoreboard, and so does the browser until it has the match.
  const inView = preview ? 'scoreboard' : chosen
  const [memory] = useState(createMemory)
  const change = useWindowChange(inView, preview, match.players.length)
  const windows = useRef<HTMLDivElement>(null)
  const showScoreboard = useCallback(() => choose('scoreboard'), [choose])
  const table = useRef<HTMLDivElement>(null)
  // The panel that is open where there are tabs.
  const [panel, setPanel] = useState<PanelName>('table')
  // Drawn at once: a field in a panel that is away takes no focus.
  const showTable = useCallback(() => flushSync(() => setPanel('table')), [])
  const focusName = useCallback(() => {
    showTable()
    table.current?.querySelector<HTMLInputElement>('[data-name]')?.focus()
  }, [showTable])
  const { question, close, askToEnd, askForNew, askToImport, reopen } = useMatchEnd(
    store,
    memory,
    showScoreboard,
    showTable,
    focusName,
  )
  const { message, say, dismiss } = useNews(store)
  const full = useFullscreen()
  const fileInput = useRef<HTMLInputElement>(null)
  // Until the match holds a score there is nothing to watch: the one thing to do stands where the
  // navbar will. In a full screen the navbar is there, for the way out.
  const firstVisit = inView === 'scoreboard' && !hasScore(match) && !full.on

  // Leaving the Table is leaving the scores, however it was left: they settle.
  useLayoutEffect(() => {
    const focused = document.activeElement
    if (inView !== 'table' && table.current?.contains(focused)) (focused as HTMLElement).blur()
  }, [inView])

  const enterScores = (byKeyboard: boolean) => {
    // Drawn at once: a field in a window that is away takes no focus.
    flushSync(() => choose('table'))
    showTable()
    if (byKeyboard) focusName()
  }

  const exportMatch = () => saveMatchFile(store.getState().match)

  // A file is read and checked whole before it may replace anything.
  const importFile = async (input: HTMLInputElement) => {
    const file = input.files?.[0]
    // So that the same file can be chosen again.
    input.value = ''
    if (!file) return
    const result = await readMatchFile(file)
    if (!result.ok) return say({ text: describeErrors(result.errors), failed: true })
    say(null)
    askToImport(result.match)
  }

  return (
    <div className="app table-sizes flex h-dvh flex-col">
      <h1 className="sr-only">Salip</h1>
      <div
        ref={windows}
        className="windows"
        data-preview={preview || undefined}
        data-switching={change.from ? true : undefined}
        data-switched={change.n > 0 || undefined}
        inert={preview}
      >
        {(inView === 'scoreboard' || change.from === 'scoreboard') && (
          <div className="window" inert={inView !== 'scoreboard'}>
            <Scoreboard
              snapshot={snapshot}
              memory={preview ? undefined : memory}
              leaving={inView !== 'scoreboard'}
              hold={change.hold}
            />
          </div>
        )}
        {!preview && (
          <div
            ref={table}
            className="window"
            data-away={(inView !== 'table' && change.from !== 'table') || undefined}
            inert={inView !== 'table'}
          >
            <TableWindow
              store={store}
              panel={panel}
              onPanel={setPanel}
              onNewMatch={askForNew}
              onEnd={askToEnd}
              onReopen={reopen}
              onExport={exportMatch}
              onImport={() => fileInput.current!.click()}
              onFullscreen={full.enter}
              say={say}
            />
          </div>
        )}
        {change.from && change.motion && (
          <change.motion.WindowMotion
            key={change.n}
            windows={windows}
            to={inView}
            onDone={change.done}
          />
        )}
        {firstVisit ? (
          <div className="bar-dock">
            <MainButton onClick={(event) => enterScores(event.detail === 0)}>
              Enter scores
            </MainButton>
          </div>
        ) : (
          <Navbar
            inView={inView}
            onChoose={choose}
            exit={full.on ? { onExit: full.exit, takeFocus: full.byKeyboard } : undefined}
          />
        )}
      </div>
      <input
        ref={fileInput}
        type="file"
        accept={CSV_FILES}
        data-testid="import-file"
        aria-label="CSV file"
        className="hidden"
        onChange={(event) => void importFile(event.currentTarget)}
      />
      <Message message={message} onDismiss={dismiss} />
      {question && (
        <ConfirmDialog question={question} onClose={close}>
          {question.exportFirst && <Button onClick={exportMatch}>Export first</Button>}
        </ConfirmDialog>
      )}
    </div>
  )
}
