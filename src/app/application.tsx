'use client'

import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { describeErrors } from '@/csv/csv'
import { hasScore } from '@/match/match'
import type { Match, Snapshot } from '@/match/model'
import { canPlay } from '@/motion/can-play'
import type { Board } from '@/motion/pictures'
import { useMotion } from '@/motion/use-motion'
import type { Hand } from '@/motion/windows'
import { createMemory } from '@/scoreboard/memory'
import { Scoreboard } from '@/scoreboard/scoreboard'
import type { MatchStore } from '@/store/store'
import { useStore, useStoreState } from '@/store/use-store'
import { Message, type Said } from '@/ui/message'
import type { AppWindow } from './app-window'
import { readMatchFile, saveMatchFile } from './match-file'
import { TableWindow } from './table-window'
import { Toggle } from './toggle'
import { useAppWindow } from './use-app-window'
import { useFullscreen } from './use-fullscreen'
import { useMatchEnd } from './use-match-end'

const SET_ASIDE: Said = {
  text: 'Your last match could not be read, so a new one was started.',
  failed: true,
}

const CSV_FILES =
  '.csv,.tsv,.txt,text/csv,text/comma-separated-values,text/tab-separated-values,text/plain'

/** What a message may do about a change holds only while the match is as that change left it. */
type News = Said & { of?: Match }

/** What the application has to say at the foot of the page, the oldest news last. */
function useNews(store: MatchStore) {
  const setAside = useSyncExternalStore(
    store.subscribe,
    () => store.getState().setAside,
    () => false,
  )
  const { match } = useStoreState(store)
  const [dismissed, setDismissed] = useState(false)
  const [said, setSaid] = useState<News | null>(null)
  // So that its Undo never takes back another change.
  if (said?.of && said.of !== match) setSaid(null)
  const message = said ?? (setAside && !dismissed ? SET_ASIDE : null)
  const say = useCallback(
    (next: Said | null) =>
      setSaid(next?.action ? { ...next, of: store.getState().match } : next),
    [store],
  )
  const dismiss = useCallback(
    () => (said ? setSaid(null) : setDismissed(true)),
    [said],
  )
  return { message, say, dismiss }
}

/** The change of window that is on the screen. */
type Change = {
  /** Which change of this page it is. */
  n: number
  from: AppWindow
  /** Where it was made to go. */
  to: AppWindow
  /** Where it goes now: asked back, it returns to `from`. */
  heading: AppWindow
  /** A hand holds it, and sets how far it has come. */
  held: boolean
  /** The board as it lay before what brought this change redrew it. */
  board: Board | null
}

const otherOf = (window: AppWindow): AppWindow => (window === 'table' ? 'scoreboard' : 'table')

/**
 * The windows as they change into one another: by a press, by the toggle that is dragged, or by
 * what calls a window. One that the page made by itself, as it takes over from the server's
 * picture, is not one to play.
 */
function useWindowChange(inView: AppWindow, preview: boolean, choose: (next: AppWindow) => void) {
  const motion = useMotion()
  const hand = useRef<Hand>({ at: 0 })
  const pictured = useState<Board | null>(null)
  const [board, setBoard] = pictured
  const [state, setState] = useState({
    shown: inView,
    preview,
    n: 0,
    change: null as Change | null,
  })
  const plays = !!motion && canPlay
  const changeTo = (from: AppWindow, to: AppWindow, n: number, held: boolean): Change => ({
    n,
    from,
    to,
    heading: to,
    held,
    board: from === 'table' ? board : null,
  })

  if (state.shown !== inView || state.preview !== preview) {
    const switched = state.shown !== inView && !state.preview
    const n = state.n + (switched ? 1 : 0)
    let { change } = state
    // One that is on its way, or in the hand, goes to where it is now asked to go.
    if (switched && change) change = { ...change, heading: inView, held: false }
    else if (switched && plays && plays()) change = changeTo(state.shown, inView, n, false)
    setState({ shown: inView, preview, n, change })
  }

  const done = useCallback(() => {
    setBoard(null)
    setState((now) => ({ ...now, change: null }))
  }, [setBoard])

  /** The toggle dragged: the other window comes with it. */
  const drag = {
    start() {
      hand.current.at = 0
      if (!plays || !plays()) return
      setState((now) => {
        const n = now.n + 1
        return { ...now, n, change: changeTo(inView, otherOf(inView), n, true) }
      })
    },
    move(at: number) {
      hand.current.at = at
      hand.current.moved?.()
    },
    end(taken: boolean) {
      if (taken) return choose(otherOf(inView))
      setState((now) =>
        now.change?.held
          ? { ...now, change: { ...now.change, heading: now.change.from, held: false } }
          : now,
      )
    },
  }

  /** Takes the picture of the board as it lies, for a change that redraws it as it starts. */
  const picture = useCallback(
    (windows: HTMLElement) => {
      if (motion && canPlay()) setBoard(motion.boardOf(windows))
    },
    [motion, setBoard],
  )

  return { change: state.change, n: state.n, motion, hand, done, drag, picture }
}

/**
 * The two windows and the toggle. The match lives in this browser, so the server draws a first
 * visit, which takes no input until the match of this browser has taken its place.
 */
export function Application() {
  const { store, preview } = useStore()
  const { match, snapshot } = useStoreState(store)
  const [chosen, choose] = useAppWindow()
  // The server draws the Scoreboard, and so does the browser until it has the match.
  const inView = preview ? 'scoreboard' : chosen
  const [memory] = useState(createMemory)
  const { change, n, motion, hand, done, drag, picture } = useWindowChange(inView, preview, choose)
  const windows = useRef<HTMLDivElement>(null)
  const showScoreboard = useCallback(() => choose('scoreboard'), [choose])
  const table = useRef<HTMLDivElement>(null)
  const { message, say, dismiss } = useNews(store)
  const { end, start, replace, reopen } = useMatchEnd(store, memory, showScoreboard, table, say)
  // After a round the Scoreboard is shown with what it showed before, so that it plays the settle.
  // The board is taken as it lies before the round settles on it.
  const showRound = useCallback(
    (before: Snapshot, settle: () => void) => {
      picture(windows.current!)
      settle()
      memory.set(before)
      showScoreboard()
    },
    [memory, showScoreboard, picture],
  )
  const full = useFullscreen()
  const fileInput = useRef<HTMLInputElement>(null)
  // Leaving the Table is leaving the scores, however it was left: they settle.
  useLayoutEffect(() => {
    const focused = document.activeElement
    if (inView !== 'table' && table.current?.contains(focused)) (focused as HTMLElement).blur()
  }, [inView])

  const exportMatch = () => saveMatchFile(store.getState().match)

  // A file is read and checked whole before it may replace anything.
  const importFile = async (input: HTMLInputElement) => {
    const file = input.files?.[0]
    // So that the same file can be chosen again.
    input.value = ''
    if (!file) return
    const result = await readMatchFile(file)
    if (!result.ok) return say({ text: describeErrors(result.errors), failed: true })
    replace(result.match)
  }

  return (
    <div className="app flex h-dvh flex-col">
      <h1 className="sr-only">Salip</h1>
      <div
        ref={windows}
        className="windows"
        data-preview={preview || undefined}
        data-switching={change ? true : undefined}
        data-switched={n > 0 || undefined}
        inert={preview}
      >
        {(inView === 'scoreboard' || change) && (
          <div
            className="window"
            data-arriving={change?.to === 'scoreboard' || undefined}
            inert={inView !== 'scoreboard'}
          >
            <Scoreboard
              snapshot={snapshot}
              memory={preview ? undefined : memory}
              leaving={change ? change.heading !== 'scoreboard' : inView !== 'scoreboard'}
              held={change?.heading === 'scoreboard'}
            />
          </div>
        )}
        {!preview && (
          <div
            ref={table}
            className="window"
            data-arriving={change?.to === 'table' || undefined}
            data-away={(inView !== 'table' && !change) || undefined}
            // Never `inert`, which styles everything in it anew: 100 ms of a slow phone's time,
            // in the first frame of the change (src/app/styles/windows.css).
            data-behind={inView !== 'table' || undefined}
          >
            <TableWindow
              store={store}
              shown={inView === 'table'}
              coming={change?.to === 'table'}
              onRound={showRound}
              onNewMatch={start}
              onEnd={end}
              onReopen={reopen}
              onExport={exportMatch}
              onImport={() => fileInput.current!.click()}
              say={say}
            />
          </div>
        )}
        {change && motion && (
          <motion.WindowMotion
            key={change.n}
            windowsRef={windows}
            to={change.heading}
            held={change.held}
            handRef={hand}
            board={change.board}
            onDone={done}
          />
        )}
        <Toggle
          inView={inView}
          onChoose={choose}
          drag={drag}
          scored={hasScore(match)}
          full={full}
        />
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
    </div>
  )
}
