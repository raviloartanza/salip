'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Snapshot } from '@/match/model'
import { describeFinal, describeStandings, sameSnapshot } from '@/match/standings'
import { canPlay } from '@/motion/can-play'
import { useColumnResponse } from '@/motion/response'
import { useRiseEnd } from '@/motion/rise'
import { reducedMotion } from '@/motion/tokens'
import { useMotion } from '@/motion/use-motion'
import { Columns } from './column'
import { FinalPicture } from './final-picture'
import { fitChampions, fitColumns, fitInTurns } from './fit'
import { createMemory, type Memory } from './memory'
import { sameMatch, settled, viewOf } from './view'
import { useWakeLock } from './wake-lock'

/** What is left of a settle under the reduced-motion preference (DESIGN.md, Motion). */
const FADE_MS = 150

type Settle = {
  from: Snapshot
  to: Snapshot
  /** Which settle of this view it is. */
  n: number
  /** `from` as it was on the screen, if that is at hand. */
  picture: HTMLElement | null
}

/** What the announcement says once `next` has taken the place of `before`. */
function sentenceAfter(before: Snapshot, next: Snapshot, said: string): string {
  // Of another match there is no change to tell, and the end is said below.
  if (!sameMatch(before, next) || before.status !== next.status) return ''
  return next.status === 'live' && settled(before, next) ? describeStandings(next) : said
}

const fit = (board: HTMLElement, lists: string) =>
  board
    .querySelectorAll<HTMLElement>(lists)
    .forEach((list) => (list.dataset.champions === undefined ? fitColumns : fitChampions)(list))

const sizeOf = (board: HTMLElement) => `${board.clientWidth}x${board.clientHeight}`

/** A copy of the list as it is drawn, for a settle to start from without measuring anything. */
function copyOf(board: HTMLElement): { size: string; list: HTMLElement } | null {
  const list = board.querySelector<HTMLElement>('[data-columns]')
  if (!list) return null
  const copy = list.cloneNode(true) as HTMLElement
  for (const over of copy.querySelectorAll('.column-over')) over.remove()
  delete copy.dataset.rise
  delete copy.dataset.columns
  copy.dataset.picture = 'drawn'
  return { size: sizeOf(board), list: copy }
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
  const [settle, setSettle] = useState<Settle | null>(null)
  const settles = useRef(0)
  const held = useRef<ReturnType<typeof copyOf>>(null)
  const playing = settle && settle.to === snapshot && !leaving ? settle : null
  const ended = useCallback(() => setSettle(null), [])
  // The finale of this match, while it plays over its last picture (DESIGN.md, Effects).
  const [finale, setFinale] = useState<Snapshot | null>(null)
  const ending = finale === snapshot && !leaving
  // Over for good once the match has moved on, or the view is leaving.
  if (finale && !ending) setFinale(null)
  const finished = useCallback(() => setFinale(null), [])
  // The end is said when the finale has shown it, however it got there.
  const unsaid = useRef<Snapshot | null>(null)
  useEffect(() => {
    if (ending) return void (unsaid.current = snapshot)
    if (unsaid.current !== snapshot || leaving) return
    unsaid.current = null
    const frame = requestAnimationFrame(() =>
      setSaid((now) => ({ ...now, sentence: describeFinal(snapshot) })),
    )
    return () => cancelAnimationFrame(frame)
  }, [ending, snapshot, leaving])
  useEffect(() => {
    const hidden = () => {
      if (document.visibilityState === 'visible') return
      setSettle(null)
      setFinale(null)
    }
    document.addEventListener('visibilitychange', hidden)
    return () => document.removeEventListener('visibilitychange', hidden)
  }, [])

  useLayoutEffect(() => {
    // One on its way out keeps what it showed: what settles now is for the next to play.
    if (leaving) return
    const seen = drawn.current
    drawn.current = snapshot
    const again = seen !== null && !memory.get() && sameSnapshot(seen, snapshot)
    const view = again ? ({ play: 'nothing' } as const) : viewOf(memory.get(), snapshot)
    if (view.play === 'rise') setRising(true)
    else if (view.play !== 'nothing') setRising(false)
    // Without its motion, or with no one to see it, a settle is over at once.
    if (view.play === 'settle' && motion && canPlay()) {
      // What this view drew last is at hand, unless the board has another size by now.
      const copy = held.current
      const drawnBefore = copy && seen === view.from && copy.size === sizeOf(root.current!)
      setSettle({
        from: view.from,
        to: snapshot,
        n: ++settles.current,
        picture: drawnBefore ? copy.list : null,
      })
    } else if (view.play === 'finale' && motion && canPlay()) {
      setFinale(snapshot)
      return memory.set(snapshot)
    } else if (
      (view.play === 'settle' || view.play === 'finale') &&
      'matchMedia' in window &&
      reducedMotion()
    ) {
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
  }, [snapshot, memory, motion, leaving])

  // Each list is measured once for what it shows: every measurement lays the page out, and a settle
  // is about to start. The first view is measured in turns, while its words are still on their way.
  // Under reduced motion they stand in their places from the first frame, so it is measured at once.
  useLayoutEffect(() => {
    const board = root.current!
    const keep = () => (held.current = copyOf(board))
    const first =
      !held.current &&
      !reducedMotion() &&
      board.querySelector<HTMLElement>('[data-columns][data-rise]')
    if (first) return fitInTurns(first, keep)
    fit(board, '[data-columns], [data-champions]')
    keep()
  }, [snapshot])
  useLayoutEffect(() => fit(root.current!, '[data-picture=""]'), [playing, ending])

  useLayoutEffect(() => {
    const element = root.current!
    const both = () => {
      fit(element, '[data-columns], [data-picture], [data-champions]')
      held.current = copyOf(element)
    }
    // The observer's first word is the size the board has, read once the page is laid out. Read
    // here, the page would be laid out in the task that draws it.
    let size: string | undefined
    const resized = () => {
      const now = sizeOf(element)
      const same = size === undefined || now === size
      size = now
      if (same) return
      // What was drawn for another size, as after a turn of the device, goes to its end.
      setSettle(null)
      setFinale(null)
      both()
    }
    const observer = 'ResizeObserver' in window ? new ResizeObserver(resized) : null
    observer?.observe(element)
    // Text measured in the fallback face is measured again in its own.
    let gone = false
    if (document.fonts && document.fonts.status !== 'loaded') {
      document.fonts.ready.then(() => !gone && both())
    }
    return () => {
      gone = true
      observer?.disconnect()
    }
  }, [])

  // At rest the columns answer the pointer and the finger.
  useColumnResponse(root, snapshot.status === 'live' && !rising && !playing && !leaving, snapshot)

  return (
    <main
      ref={root}
      aria-label="Scoreboard"
      className="board"
      data-status={snapshot.status}
      data-playing={playing ? true : undefined}
      data-finale={ending || undefined}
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
      {ending && motion && (
        <>
          <div key="before-finale" className="before" aria-hidden inert>
            <Columns
              standings={snapshot.standings}
              wide={wideColumns(snapshot)}
              label="Standings before"
              picture
            />
          </div>
          <motion.FinaleMotion board={root} snapshot={snapshot} hold={hold} onDone={finished} />
        </>
      )}
      {playing && (
        <div
          key={`before-${playing.n}`}
          ref={(element) => {
            if (playing.picture) element?.replaceChildren(playing.picture)
          }}
          className="before"
          aria-hidden="true"
          inert
        >
          {!playing.picture && (
            <Columns
              standings={playing.from.standings}
              wide={wideColumns(playing.from)}
              label="Standings before"
              picture
            />
          )}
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
