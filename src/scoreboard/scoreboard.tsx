'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import type { Snapshot } from '@/match/model'
import { describeFinal, describeStandings } from '@/match/standings'
import { Columns } from './column'
import { FinalPicture } from './final-picture'
import { fitColumns } from './fit'
import { createMemory, type Memory } from './memory'
import { sameMatch, settled, viewOf } from './view'
import { useWakeLock } from './wake-lock'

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
export function Scoreboard({ snapshot, memory: kept }: { snapshot: Snapshot; memory?: Memory }) {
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

  useLayoutEffect(() => {
    const view = viewOf(memory.get(), snapshot)
    if (view.play !== 'finale') return memory.set(snapshot)
    // The end is said a frame later: this view may have opened after the match ended, and a region
    // that is new says nothing of what it already holds.
    const frame = requestAnimationFrame(() => {
      memory.set(snapshot)
      setSaid((now) => ({ ...now, sentence: describeFinal(snapshot) }))
    })
    return () => cancelAnimationFrame(frame)
  }, [snapshot, memory])

  useLayoutEffect(() => {
    const element = root.current!
    const fit = () => element.querySelectorAll<HTMLElement>('[data-columns]').forEach(fitColumns)
    fit()
    const observer = 'ResizeObserver' in window ? new ResizeObserver(fit) : null
    observer?.observe(element)
    // Text measured in the fallback face is measured again in its own.
    let gone = false
    document.fonts?.ready.then(() => !gone && fit())
    return () => {
      gone = true
      observer?.disconnect()
    }
  }, [snapshot])

  return (
    <main ref={root} aria-label="Scoreboard" className="board" data-status={snapshot.status}>
      {snapshot.status === 'ended' ? (
        <FinalPicture snapshot={snapshot} />
      ) : (
        <Columns
          standings={snapshot.standings}
          wide={wideColumns(snapshot)}
          label="Standings"
        />
      )}
      <p data-testid="board-announcement" aria-live="polite" className="sr-only">
        {said.sentence}
      </p>
    </main>
  )
}
