'use client'

import { type CSSProperties, type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import type { Snapshot, Standing } from '@/match/model'
import { describeFinal, describeStandings, formatScore } from '@/match/standings'
import type { BoardHandle, BoardPlay } from '@/motion/board'
import { drift } from '@/motion/ambient'
import { gridStart } from '@/motion/grid-start'
import { useMotion } from '@/motion/use-motion'
import { WIN_RULE_NAMES } from '@/ui/win-rules'
import { FinalPicture } from './final-picture'
import { fitChampion, fitNames } from './fit'
import { behind, finaleOrder, roundLabel, settled, viewOf } from './lanes'
import { createMemory, type Memory } from './memory'
import { useWakeLock } from './wake-lock'

/** What plays besides the lanes: the finale over them, or the way back from its last picture. */
type Scene = { play: 'finale' } | { play: 'reopen'; from: Snapshot }

/** A motion that waits until what it moves has been drawn. */
type Pending =
  | ({ play: 'settle' } & BoardPlay)
  | { play: 'finale' | 'enter'; to: Snapshot }

/** What the announcement says once `next` has taken the place of `before`. */
function sentenceAfter(before: Snapshot, next: Snapshot, said: string): string {
  // The end is said when the finale reaches it, and a reopened match takes it back.
  if (before.status !== next.status) return ''
  return next.status === 'live' && settled(before, next) ? describeStandings(next) : said
}

/**
 * The viewing panel. It draws the snapshot it is given and nothing else, so the operator's panel and
 * the shared page are the same component. It plays from what it last showed, which `memory` keeps
 * for it while it is away from the screen.
 */
export function Scoreboard({
  snapshot,
  memory: kept,
  hold = false,
  reconnecting = false,
  offer,
}: {
  snapshot: Snapshot
  memory?: Memory
  /** Something lies over the panel, so what it has to play waits. */
  hold?: boolean
  /** The connection is lost, and these are the last standings that came. */
  reconnecting?: boolean
  /** What the operator is offered once the match has ended. */
  offer?: ReactNode
}) {
  useWakeLock()
  const [own] = useState(createMemory)
  const memory = kept ?? own
  const [firstView] = useState(() => viewOf(memory.get(), snapshot).play === 'grid-start')
  // A view that plays the way from what was shown last starts from there, and `snapshot` then takes
  // its place. Any other view draws `snapshot` straight away.
  const [drawn, setDrawn] = useState(() => {
    const shown = memory.get()
    if (!shown) return snapshot
    const { play } = viewOf(shown, snapshot)
    return play === 'settle' || play === 'finale' ? shown : snapshot
  })
  const [scene, setScene] = useState<Scene | null>(null)
  const motion = useMotion(true)
  const root = useRef<HTMLElement>(null)
  const live = useRef<HTMLDivElement>(null)
  const board = useRef<BoardHandle>(null)
  const pending = useRef<Pending | null>(null)

  // A settle and the end are announced once, in one sentence. Set while rendering, so that a rename
  // does not say it again.
  const [said, setSaid] = useState({ snapshot, sentence: '' })
  if (said.snapshot !== snapshot) {
    setSaid({ snapshot, sentence: sentenceAfter(said.snapshot, snapshot, said.sentence) })
  }

  useLayoutEffect(() => {
    if (hold) return board.current?.finish()
    const view = viewOf(memory.get(), snapshot)
    memory.set(snapshot)
    // A finale that is still running ends at once when the match is reopened or replaced.
    if (['reopen', 'grid-start', 'replaced'].includes(view.play)) board.current?.finish()
    if (view.play === 'settle' && board.current) {
      // Measured while the old standings are still on the screen.
      const before = board.current.capture()
      pending.current = { play: 'settle', from: view.from, to: snapshot, before }
    }
    // Second renders on purpose: the old picture had to be on the screen until here.
    if (view.play === 'finale') {
      // Without the motion, the last picture is there at once.
      if (board.current) {
        pending.current = { play: 'finale', to: snapshot }
        setScene({ play: 'finale' })
      } else setSaid((now) => ({ ...now, sentence: describeFinal(snapshot) }))
    }
    if (view.play === 'reopen') {
      setScene(board.current && drawn !== snapshot ? { play: 'reopen', from: drawn } : null)
    }
    if (view.play === 'replaced') setScene(null)
    if (view.play === 'grid-start') {
      setScene(null)
      if (drawn === snapshot) gridStart(root.current!)
      else pending.current = { play: 'enter', to: snapshot }
    }
    if (drawn !== snapshot) setDrawn(snapshot)
  }, [snapshot, hold, drawn, memory])

  // The names are fitted before the motion measures them.
  useLayoutEffect(() => {
    const element = root.current!
    const fit = () => {
      fitNames([...element.querySelectorAll<HTMLElement>('[data-name]')])
      element.querySelectorAll<HTMLElement>('[data-champion-name]').forEach(fitChampion)
    }
    fit()
    let width = element.clientWidth
    let height = element.clientHeight
    const observer =
      'ResizeObserver' in window
        ? new ResizeObserver(() => {
            if (element.clientWidth === width && element.clientHeight === height) return
            width = element.clientWidth
            height = element.clientHeight
            board.current?.finish()
            fit()
          })
        : null
    observer?.observe(element)
    // A name measured in the fallback face is measured again in its own.
    let gone = false
    document.fonts?.ready.then(() => !gone && fit())
    return () => {
      gone = true
      observer?.disconnect()
    }
  }, [drawn])

  useLayoutEffect(() => {
    const next = pending.current
    if (next?.to !== drawn) return
    pending.current = null
    if (next.play === 'settle') board.current?.play(next)
    else if (next.play === 'enter') gridStart(root.current!)
    else {
      // A key that skips the finale must not press whatever had the focus.
      if (!(document.activeElement instanceof HTMLInputElement)) {
        root.current!.focus({ preventScroll: true })
      }
      board.current?.finale(finaleOrder(drawn.standings), () => {
        setScene(null)
        // Not when the match has been reopened or replaced meanwhile.
        const now = memory.get()
        if (now?.status === 'ended') {
          setSaid((before) => ({ ...before, sentence: describeFinal(now) }))
        }
      })
    }
  }, [drawn, memory])

  useLayoutEffect(() => drift(root.current!), [drawn])

  const { standings, status } = drawn
  const gaps = behind(standings)
  const playing = scene?.play === 'finale'
  const final = scene?.play === 'reopen' ? scene.from : status === 'ended' ? drawn : null

  return (
    <main
      ref={root}
      aria-label="Scoreboard"
      tabIndex={-1}
      className="board"
      data-status={status}
      data-few={standings.length <= 8 || undefined}
      data-waiting={(hold && firstView) || undefined}
      data-reopening={scene?.play === 'reopen' || undefined}
    >
      <div ref={live} className="board-live">
        <BoardHead snapshot={drawn} reconnecting={reconnecting} />
        {(status === 'live' || playing) && (
          <div className="lanes" aria-hidden={playing || undefined}>
            <ol aria-label="Standings" className="lanes-list">
              {standings.map((row, index) => (
                <Lane key={row.id} row={row} gap={gaps[index]} ended={status === 'ended'} />
              ))}
            </ol>
            {/* Where the lane of a removed player leaves from. */}
            <div data-ghosts aria-hidden />
          </div>
        )}
      </div>
      {final && (
        <FinalPicture
          snapshot={final}
          head={<BoardHead snapshot={final} reconnecting={reconnecting} />}
          offer={final === drawn && offer}
          leaving={final !== drawn}
        />
      )}
      {/* Reopened: the Shutter brings the lanes back over the last picture. */}
      {motion && scene?.play === 'reopen' && (
        <motion.Shutter incoming={live} onDone={() => setScene(null)} />
      )}
      <p data-testid="board-announcement" aria-live="polite" className="sr-only">
        {said.sentence}
      </p>
      {motion && <motion.BoardMotion ref={board} root={root} />}
    </main>
  )
}

/** The match name, the round, the win rule, and the status. */
export function BoardHead({
  snapshot: { name, round, winRule, status },
  reconnecting = false,
}: {
  snapshot: Snapshot
  reconnecting?: boolean
}) {
  return (
    <header className="board-head">
      <h2 className="board-name">{name}</h2>
      <p className="board-facts label">
        <span>{roundLabel(round)}</span>
        <span>{WIN_RULE_NAMES[winRule]}</span>
        <span className="board-status" data-reconnecting={reconnecting || undefined}>
          {reconnecting ? 'Reconnecting' : status === 'live' ? 'Live' : 'Final'}
        </span>
      </p>
    </header>
  )
}

function Lane({ row, gap, ended }: { row: Standing; gap: number; ended: boolean }) {
  const leader = row.rank === 1
  const look = leader ? 'leader' : 'plain'
  return (
    <li
      className="lane"
      data-lane={row.id}
      data-tall={leader || undefined}
      data-wide={leader || undefined}
      data-fill={look}
      data-ink={look}
      style={{ '--behind': gap } as CSSProperties}
    >
      <div aria-hidden className="lane-shape">
        <span className="lane-stripes" />
        <span className="lane-wipe" />
      </div>
      <div className="lane-content">
        <span data-rank className="lane-slab">
          {row.rank === null ? (
            <>
              <span aria-hidden>–</span>
              <span className="sr-only">No rank</span>
            </>
          ) : (
            row.rank
          )}
          {leader && (
            <>
              <span aria-hidden className="leader-mark" />
              <span className="sr-only">{ended ? 'Champion' : 'Leader'}</span>
            </>
          )}
        </span>
        <span data-name className="lane-name">
          {row.name}
        </span>
        <span className="lane-score">
          <span data-total className="lane-total">
            {formatScore(row.total)}
          </span>
        </span>
        <span aria-hidden data-change className="lane-change" />
      </div>
      {/* The finale's cut through the lane. */}
      <span aria-hidden className="lane-strike" />
    </li>
  )
}
