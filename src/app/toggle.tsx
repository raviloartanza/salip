'use client'

import { useEffect, useRef, useState } from 'react'
import { type Grip, useToggleHand } from '@/motion/toggle-hand'
import { Dock, DockLogo, FullscreenButton } from '@/ui/dock'
import type { AppWindow } from './app-window'

/**
 * The call of the word "Table" on a first visit: the stylesheet plays it three times, and it starts
 * again at the first movement after it has ended.
 */
function useCall(on: boolean) {
  const [calling, setCalling] = useState(true)
  useEffect(() => {
    if (!on) return
    const again = () => setCalling(true)
    document.addEventListener('pointermove', again, true)
    document.addEventListener('keydown', again, true)
    return () => {
      document.removeEventListener('pointermove', again, true)
      document.removeEventListener('keydown', again, true)
    }
  }, [on])
  return { calling: on && calling, done: () => setCalling(false) }
}

/**
 * Two words with the logo between them, and the fullscreen button beside them. On the Scoreboard of a
 * match with a score it draws together into the logo.
 */
export function Toggle({
  inView,
  onChoose,
  drag,
  scored,
  full,
}: {
  inView: AppWindow
  onChoose: (next: AppWindow) => void
  /** What the window behind does while the toggle is dragged. */
  drag: Grip
  /** The match holds a score: until then there is nothing to watch, and the toggle says where to go. */
  scored: boolean
  full: { on: boolean; enter: () => void; exit: () => void }
}) {
  const call = useCall(inView === 'scoreboard' && !scored)
  const nav = useRef<HTMLElement>(null)
  const hand = useToggleHand(nav, inView === 'table', drag)
  const word = (value: AppWindow, name: string) => (
    <button
      type="button"
      className="dock-word"
      aria-current={inView === value ? 'true' : undefined}
      data-call={(value === 'table' && call.calling) || undefined}
      onAnimationEnd={value === 'table' ? call.done : undefined}
      onClick={() => onChoose(value)}
    >
      {name}
    </button>
  )
  // The words once more, in black, seen through the accent block only: the type changes its colour
  // exactly where the block passes.
  const copy = (value: AppWindow, name: string) => (
    <span className="dock-copy" data-ch={name} data-current={inView === value || undefined} />
  )
  return (
    <Dock
      rests={inView === 'scoreboard' && scored}
      beside={<FullscreenButton on={full.on} onEnter={full.enter} onExit={full.exit} />}
    >
      <nav ref={nav} aria-label="Windows" className="dock-windows" data-window={inView} {...hand}>
        <span aria-hidden className="dock-mark">
          <span className="dock-knockout">
            {copy('scoreboard', 'Scoreboard')}
            {copy('table', 'Table')}
          </span>
        </span>
        {word('scoreboard', 'Scoreboard')}
        <DockLogo />
        {word('table', 'Table')}
      </nav>
    </Dock>
  )
}
