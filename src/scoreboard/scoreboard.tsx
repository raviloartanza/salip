'use client'

import { type CSSProperties, useLayoutEffect, useRef, useState } from 'react'
import type { Snapshot, Standing } from '@/match/model'
import { describeStandings, formatScore } from '@/match/standings'
import type { BoardHandle, BoardPlay } from '@/motion/board'
import { drift } from '@/motion/ambient'
import { gridStart } from '@/motion/grid-start'
import { useMotion } from '@/motion/use-motion'
import { WIN_RULE_NAMES } from '@/ui/win-rules'
import { fitNames } from './fit'
import { behind, roundLabel, settled, viewOf } from './lanes'
import { createMemory, type Memory } from './memory'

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
}: {
  snapshot: Snapshot
  memory?: Memory
  /** Something lies over the panel, so what it has to play waits. */
  hold?: boolean
  /** The connection is lost, and these are the last standings that came. */
  reconnecting?: boolean
}) {
  const [own] = useState(createMemory)
  const memory = kept ?? own
  const [firstView] = useState(() => memory.get() === null)
  // A view starts from what was shown last, and `snapshot` then takes its place with the motion.
  const [drawn, setDrawn] = useState(() => memory.get() ?? snapshot)
  const motion = useMotion(true)
  const root = useRef<HTMLElement>(null)
  const board = useRef<BoardHandle>(null)
  const pending = useRef<BoardPlay | null>(null)

  // A settle is announced once, in one sentence. Set while rendering, so that a rename does not
  // say it again.
  const [said, setSaid] = useState({ snapshot, sentence: '' })
  if (said.snapshot !== snapshot) {
    const sentence = settled(said.snapshot, snapshot) ? describeStandings(snapshot) : said.sentence
    setSaid({ snapshot, sentence })
  }

  useLayoutEffect(() => {
    if (hold) return board.current?.finish()
    const view = viewOf(memory.get(), snapshot)
    memory.set(snapshot)
    if (view.play === 'grid-start') gridStart(root.current!)
    if (view.play === 'settle' && board.current) {
      // Measured while the old standings are still on the screen.
      pending.current = { from: view.from, to: snapshot, before: board.current.capture() }
    }
    // A second render on purpose: the old standings had to be on the screen to be measured.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (drawn !== snapshot) setDrawn(snapshot)
  }, [snapshot, hold, drawn, memory])

  // The names are fitted before the motion measures the lanes.
  useLayoutEffect(() => {
    const element = root.current!
    const fit = () => fitNames([...element.querySelectorAll<HTMLElement>('[data-name]')])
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
    board.current?.play(next)
  }, [drawn])

  useLayoutEffect(() => drift(root.current!), [drawn])

  const { standings, status } = drawn
  const gaps = behind(standings)

  return (
    <main
      ref={root}
      aria-label="Scoreboard"
      className="board"
      data-status={status}
      data-few={standings.length <= 8 || undefined}
      data-waiting={(hold && firstView) || undefined}
    >
      <BoardHead snapshot={drawn} reconnecting={reconnecting} />
      <div className="lanes">
        <ol aria-label="Standings" className="lanes-list">
          {standings.map((row, index) => (
            <Lane key={row.id} row={row} gap={gaps[index]} ended={status === 'ended'} />
          ))}
        </ol>
        {/* Where the lane of a removed player leaves from. */}
        <div data-ghosts aria-hidden />
      </div>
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
    </li>
  )
}
