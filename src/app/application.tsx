'use client'

import Image from 'next/image'
import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useMotion } from '@/motion/use-motion'
import { createMemory, type Memory } from '@/scoreboard/memory'
import { BoardHead, Scoreboard } from '@/scoreboard/scoreboard'
import type { MatchStore } from '@/store/store'
import { useStore, useStoreState } from '@/store/use-store'
import { TablePanel } from '@/table/table-panel'
import { MainButton } from '@/ui/button'
import { ConfirmDialog } from '@/ui/confirm-dialog'
import { PanelSwitch } from '@/ui/panel-switch'
import { EndControl } from './end-control'
import { MatchMenu } from './match-menu'
import { MatchName } from './match-name'
import type { Panel } from './panel'
import { ShareControl } from './share-control'
import { useMatchEnd } from './use-match-end'
import { usePanel } from './use-panel'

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
  const { question, close, askToEnd, askForNew } = useMatchEnd(store, memory, showScoreboard)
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

  const stateOf = (name: Panel) => {
    if (name === panel) return leaving ? 'incoming' : 'shown'
    return name === leaving ? 'leaving' : 'away'
  }
  const panelProps = (name: Panel) => ({
    'data-state': stateOf(name),
    inert: name !== panel,
    className: 'panel',
  })

  return (
    <div className="app table-sizes flex h-dvh flex-col">
      <header className="on-surface flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surface px-4 md:h-16 md:gap-4 md:px-8 lg:px-12">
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
            <MatchName store={store} />
          </div>
        </div>
        <PanelSwitch panel={panel} onChoose={choose} className="max-md:hidden" />
        <ShareControl store={store} preview={preview} />
        <MatchMenu store={preview ? null : store} onNewMatch={askForNew} />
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
        {motion && leaving && (
          <motion.Shutter
            key={panel}
            incoming={panel === 'table' ? table : board}
            onDone={() => setLeaving(null)}
          />
        )}
      </div>
      <footer className="on-surface flex shrink-0 items-center gap-2 border-t border-line bg-surface px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:hidden">
        <PanelSwitch panel={panel} onChoose={choose} className="min-w-0 flex-1" />
        <EndControl store={store} onEnd={askToEnd} className="shrink-0" />
      </footer>
      {question && <ConfirmDialog question={question} onClose={close} />}
    </div>
  )
}
