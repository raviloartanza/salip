'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Snapshot } from '@/match/model'
import { describeFinal, describeStandings, sameSnapshot } from '@/match/standings'
import { canPlay } from '@/motion/can-play'
import { useRiseEnd } from '@/motion/rise'
import { reducedMotion } from '@/motion/tokens'
import { useMotion } from '@/motion/use-motion'
import { Columns } from './column'
import { FinalPicture } from './final-picture'
import { fitColumns } from './fit'
import { createMemory, type Memory } from './memory'
import { sameMatch, settled, viewOf } from './view'
import { useWakeLock } from './wake-lock'

/** What is left of a settle under the reduced-motion preference (DESIGN.md, Motion). */
const FADE_MS = 150

/** What the announcement says once `next` has taken the place of `before`. */
function sentenceAfter(before: Snapshot, next: Snapshot, said: string): string {
  // Of another match there is no change to tell, and the end is said below.
  if (!sameMatch(before, next) || before.status !== next.status) return ''
  return next.status === 'live' && settled(before, next) ? describeStandings(next) : said
}

/** Those whose columns are wider: the leaders, unless everybody leads. */
function wideColumns({ standings }: Snapshot) {
  const leaders = standings.filter((row) => row.rank === 1)
  return new Set((leaders.length < standings.length ? leaders : []).map((row) => row.id))
}

/**
 * The viewing window. It draws the snapshot it is given and nothing else, so the operator's window
 * and the shared page are the same component. What it last showed is kept in `memory` while it is
 * away from the screen: from there to `snapshot` is what there is to play.
 */
export function Scoreboard({
  snapshot,
  memory: kept,
  hold = 0,
  leaving = false,
}: {
  snapshot: Snapshot
  memory?: Memory
  /** The seconds that a change of window takes, before which nothing settles. */
  hold?: number
  /** Another window is taking this one's place. */
  leaving?: boolean
}) {
  useWakeLock()
  const [own] = useState(createMemory)
  const memory = kept ?? own
  const root = useRef<HTMLElement>(null)

  // A settle is announced once, in one sentence. Set while rendering, so that a rename does not say
  // it again. With another memory comes another match, of which there is no change to tell.
  const [said, setSaid] = useState({ snapshot, memory: kept, sentence: '' })
  if (said.snapshot !== snapshot) {
    const sentence =
      said.memory === kept ? sentenceAfter(said.snapshot, snapshot, said.sentence) : ''
    setSaid({ snapshot, memory: kept, sentence })
  }

  // The server's picture is a first view too, so that it rises without waiting for any script.
  const [rising, setRising] = useState(() => !memory.get() && snapshot.status !== 'ended')
  const risen = useCallback(() => setRising(false), [])
  useRiseEnd(root, rising, snapshot, risen)
  // What this view drew last, which another memory does not know.
  const drawn = useRef<Snapshot | null>(null)

  // The settle that is playing, from the standings that were on the screen. One to a snapshot: the
  // next one, or a view that leaves, ends it where it would have ended.
  const motion = useMotion()
  const [settle, setSettle] = useState<{ from: Snapshot; to: Snapshot; n: number } | null>(null)
  const settles = useRef(0)
  const playing = settle && settle.to === snapshot && !leaving ? settle : null
  const ended = useCallback(() => setSettle(null), [])
  useEffect(() => {
    const hidden = () => document.visibilityState !== 'visible' && setSettle(null)
    document.addEventListener('visibilitychange', hidden)
    return () => document.removeEventListener('visibilitychange', hidden)
  }, [])

  useLayoutEffect(() => {
    const seen = drawn.current
    drawn.current = snapshot
    const again = seen !== null && !memory.get() && sameSnapshot(seen, snapshot)
    const view = again ? ({ play: 'nothing' } as const) : viewOf(memory.get(), snapshot)
    if (view.play === 'rise') setRising(true)
    else if (view.play !== 'nothing') setRising(false)
    // Without its motion, or with no one to see it, a settle is over at once.
    if (view.play === 'settle' && motion && canPlay()) {
      setSettle({ from: view.from, to: snapshot, n: ++settles.current })
    } else if (view.play === 'settle' && 'matchMedia' in window && reducedMotion()) {
      root.current?.animate?.({ opacity: [0, 1] }, FADE_MS)
    }
    if (view.play !== 'finale') return memory.set(snapshot)
    // The end is said a frame later: this view may have opened after the match ended, and a region
    // that is new says nothing of what it already holds.
    const frame = requestAnimationFrame(() => {
      memory.set(snapshot)
      setSaid((now) => ({ ...now, sentence: describeFinal(snapshot) }))
    })
    return () => cancelAnimationFrame(frame)
  }, [snapshot, memory, motion])

  useLayoutEffect(() => {
    const element = root.current!
    const fit = () =>
      element.querySelectorAll<HTMLElement>('[data-columns], [data-picture]').forEach(fitColumns)
    fit()
    // A settle that was drawn for another size, as after a turn of the device, goes to its end.
    let size = ''
    const resized = () => {
      const now = `${element.clientWidth}x${element.clientHeight}`
      if (size && now !== size) setSettle(null)
      size = now
      fit()
    }
    const observer = 'ResizeObserver' in window ? new ResizeObserver(resized) : null
    observer?.observe(element)
    // Text measured in the fallback face is measured again in its own.
    let gone = false
    document.fonts?.ready.then(() => !gone && fit())
    return () => {
      gone = true
      observer?.disconnect()
    }
  }, [snapshot, playing])

  return (
    <main
      ref={root}
      aria-label="Scoreboard"
      className="board"
      data-status={snapshot.status}
      data-playing={playing ? true : undefined}
    >
      {snapshot.status === 'ended' ? (
        <FinalPicture snapshot={snapshot} />
      ) : (
        <Columns
          standings={snapshot.standings}
          wide={wideColumns(snapshot)}
          label="Standings"
          rising={rising}
        />
      )}
      {playing && (
        <div className="before" aria-hidden="true" inert>
          <Columns
            standings={playing.from.standings}
            wide={wideColumns(playing.from)}
            label="Standings before"
            picture
          />
        </div>
      )}
      {playing && motion && (
        <motion.SettleMotion
          key={playing.n}
          board={root}
          from={playing.from}
          to={snapshot}
          hold={hold}
          onDone={ended}
        />
      )}
      <p data-testid="board-announcement" aria-live="polite" className="sr-only">
        {said.sentence}
      </p>
    </main>
  )
}
