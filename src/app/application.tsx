'use client'

import { Maximize } from 'lucide-react'
import Image from 'next/image'
import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useMotion } from '@/motion/use-motion'
import { createMemory, type Memory } from '@/scoreboard/memory'
import { BoardHead, Scoreboard } from '@/scoreboard/scoreboard'
import type { MatchStore } from '@/store/store'
import { useStore, useStoreState } from '@/store/use-store'
import { TablePanel } from '@/table/table-panel'
import { Button, IconButton, MainButton } from '@/ui/button'
import { ConfirmDialog } from '@/ui/confirm-dialog'
import { Message, type Said } from '@/ui/message'
import { PanelSwitch } from '@/ui/panel-switch'
import { describeErrors } from '@/csv/csv'
import { EndControl } from './end-control'
import { ExitControl } from './exit-control'
import { readMatchFile, saveMatchFile } from './match-file'
import { MatchMenu } from './match-menu'
import { MatchName } from './match-name'
import type { Panel } from './panel'
import { ShareControl } from './share-control'
import { useFullscreen } from './use-fullscreen'
import { useMatchEnd } from './use-match-end'
import { usePanel } from './use-panel'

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

/** The operator's Scoreboard: the shared component, given the snapshot of this browser's match. */
function Board({
  store,
  memory,
  hold,
  onNewMatch,
}: {
  store: MatchStore
  memory: Memory
  hold: boolean
  onNewMatch: () => void
}) {
  const { snapshot } = useStoreState(store)
  return (
    <Scoreboard
      snapshot={snapshot}
      memory={memory}
      hold={hold}
      offer={<MainButton onClick={onNewMatch}>New match</MainButton>}
    />
  )
}

/**
 * The bars and the panel. The match lives in this browser, so the server draws a first visit, which
 * takes no input until the match of this browser has taken its place.
 */
export function Application() {
  const { store, preview } = useStore()
  const [panel, choose] = usePanel()
  const motion = useMotion()
  const [memory] = useState(createMemory)
  const showScoreboard = useCallback(() => choose('scoreboard'), [choose])
  const nameField = useRef<HTMLInputElement>(null)
  const focusName = useCallback(() => nameField.current?.focus(), [])
  const { question, close, askToEnd, askForNew, askToImport } = useMatchEnd(
    store,
    memory,
    showScoreboard,
    focusName,
  )
  const { message, say, dismiss } = useNews(store)
  const full = useFullscreen()
  const app = useRef<HTMLDivElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [shown, setShown] = useState(panel)
  // The panel that is still in view while the Shutter brings the other one in.
  const [leaving, setLeaving] = useState<Panel | null>(null)
  if (shown !== panel) {
    setShown(panel)
    setLeaving(motion && !preview ? shown : null)
  }
  const table = useRef<HTMLDivElement>(null)
  const board = useRef<HTMLDivElement>(null)

  // Leaving the Table is leaving the scores, however it was left: they settle.
  useLayoutEffect(() => {
    const focused = document.activeElement
    if (panel !== 'table' && table.current!.contains(focused)) (focused as HTMLElement).blur()
  }, [panel])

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

  // The panel that has just filled the screen comes in by the Shutter, as one switched to does.
  const entering = full.entering && !!motion && !leaving
  const stateOf = (name: Panel) => {
    if (name === panel) return leaving || entering ? 'incoming' : 'shown'
    return name === leaving ? 'leaving' : 'away'
  }
  const panelProps = (name: Panel) => ({
    'data-state': stateOf(name),
    inert: name !== panel,
    className: 'panel',
  })

  const barClass = full.on ? 'hidden' : 'flex'

  return (
    <div ref={app} className="app table-sizes flex h-dvh flex-col" data-full={full.on || undefined}>
      <header
        className={`on-surface edge ${barClass} h-[calc(3.5rem+env(safe-area-inset-top))] shrink-0 items-center gap-2 border-b border-line bg-surface pt-[env(safe-area-inset-top)] md:h-[calc(4rem+env(safe-area-inset-top))] md:gap-4`}
      >
        {/* The phone's bar has no logo (DESIGN.md), and its name is for screen readers alone. */}
        <h1 className="sr-only md:not-sr-only md:flex md:shrink-0 md:items-center md:gap-3">
          <Image
            src="/logo/salip_black.svg"
            alt=""
            width={28}
            height={28}
            loading="eager"
            className="max-md:hidden dark:hidden"
          />
          <Image
            src="/logo/salip_white.svg"
            alt=""
            width={28}
            height={28}
            loading="eager"
            className="hidden md:dark:block"
          />
          <span className="font-name text-lg font-bold uppercase md:sr-only lg:not-sr-only">
            Salip
          </span>
        </h1>
        <div className="min-w-0 flex-1">
          <div className="max-w-2xl" data-preview={preview || undefined} inert={preview}>
            <MatchName store={store} ref={nameField} />
          </div>
        </div>
        <PanelSwitch panel={panel} onChoose={choose} className="max-md:hidden" />
        <ShareControl store={store} preview={preview} />
        <MatchMenu
          store={preview ? null : store}
          onNewMatch={askForNew}
          onExport={exportMatch}
          onImport={() => fileInput.current!.click()}
          onFullscreen={full.enter}
        />
        <IconButton
          label="Fullscreen"
          onClick={(event) => full.enter(event.detail === 0)}
          className="max-md:hidden"
        >
          <Maximize aria-hidden size={20} />
        </IconButton>
        <EndControl store={store} onEnd={askToEnd} className="shrink-0 max-md:hidden" />
      </header>
      <div className="panels">
        <div ref={table} {...panelProps('table')}>
          <div
            className="flex min-h-0 flex-1 flex-col"
            data-preview={preview || undefined}
            inert={preview}
          >
            <TablePanel store={store} onNewMatch={askForNew} />
          </div>
        </div>
        {preview && (
          <div aria-hidden className="panel board-preview">
            <div className="board">
              <BoardHead snapshot={store.getState().snapshot} />
            </div>
          </div>
        )}
        {!preview && (panel === 'scoreboard' || leaving === 'scoreboard') && (
          <div ref={board} {...panelProps('scoreboard')}>
            <Board store={store} memory={memory} hold={leaving !== null} onNewMatch={askForNew} />
          </div>
        )}
        {motion && (leaving || entering) && (
          <motion.Shutter
            key={leaving ? panel : 'full'}
            incoming={panel === 'table' ? table : board}
            onDone={leaving ? () => setLeaving(null) : full.entered}
          />
        )}
      </div>
      <footer
        className={`on-surface edge ${barClass} shrink-0 items-center gap-2 border-t border-line bg-surface pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:hidden`}
      >
        <PanelSwitch panel={panel} onChoose={choose} className="min-w-0 flex-1" />
        <EndControl store={store} onEnd={askToEnd} className="shrink-0" />
      </footer>
      {full.on && <ExitControl root={app} onExit={full.exit} takeFocus={full.byKeyboard} />}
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
