'use client'

import { type RefObject, useRef } from 'react'
import type { Snapshot } from '@/match/model'
import type { MatchStore } from '@/store/store'
import { Flip, gsap, motionTokens, useGSAP } from './setup'
import { FADE } from './timing'
import { reducedMotion } from './tokens'

const rowsOf = (grid: HTMLElement) => [
  ...grid.querySelectorAll<HTMLTableRowElement>('tbody tr[data-player]'),
]

/** A copy of a row, which lies over the grid where the row was and leaves to the right. */
function ghostOf(grid: HTMLElement, row: HTMLTableRowElement): HTMLElement {
  const host = grid.parentElement!
  const ghost = document.createElement('div')
  const table = grid.querySelector('table')!.cloneNode(false) as HTMLTableElement
  const copy = row.cloneNode(true) as HTMLTableRowElement
  // Nothing may take it for a row of the match.
  for (const element of [copy, ...copy.querySelectorAll<HTMLElement>('*')]) {
    for (const name of Object.keys(element.dataset)) delete element.dataset[name]
  }
  table.append(document.createElement('tbody'))
  table.tBodies[0].append(copy)
  ghost.className = 'row-ghost'
  ghost.inert = true
  ghost.setAttribute('aria-hidden', 'true')
  ghost.append(table)
  const from = host.getBoundingClientRect()
  ghost.style.top = `${row.getBoundingClientRect().top - from.top}px`
  ghost.style.left = `${grid.getBoundingClientRect().left - from.left}px`
  ghost.style.width = `${grid.clientWidth}px`
  return ghost
}

/** `order` holds the players as their rows stood, top down. */
type Shot = { state: Flip.FlipState; order: string[]; gone: HTMLElement[] }

/** Slide from the captured order to the one on the screen. Returns what takes it to its end. */
function slide(grid: HTMLElement, shot: Shot, done: () => void): () => void {
  const { cut } = motionTokens()
  const rows = rowsOf(grid)
  const written = document.activeElement?.closest('tr')
  const others = rows.filter((row) => row !== written)
  const timeline = gsap.timeline()

  if (reducedMotion()) {
    timeline.fromTo(others, { opacity: 0 }, { opacity: 1, duration: FADE })
  } else {
    // A row that climbs lies above those it passes, and the row being written above all of them,
    // under the header.
    const was = (row: HTMLTableRowElement) => shot.order.indexOf(row.dataset.player!)
    others.forEach((row) => {
      const climbs = was(row) > rows.indexOf(row)
      gsap.set(row, { position: 'relative', zIndex: climbs ? 2 : 1 })
    })
    if (written) gsap.set(written, { position: 'relative', zIndex: 15 })
    const kept = others.filter((row) => was(row) >= 0)
    const joined = others.filter((row) => was(row) < 0)
    const timing = { duration: cut, ease: 'salip-cut' }
    timeline.add(Flip.from(shot.state, { targets: kept, simple: true, ...timing }), 0)
    if (joined.length) timeline.from(joined, { x: -grid.clientWidth, ...timing }, 0)
    for (const ghost of shot.gone) {
      grid.parentElement!.append(ghost)
      // Scrolled as the grid is, so that the columns that stay do so in the copy too.
      ghost.scrollLeft = grid.scrollLeft
      timeline.to(ghost, { x: grid.clientWidth, ...timing }, 0)
    }
  }

  const finish = () => {
    timeline.progress(1).kill()
    gsap.set(rows, { clearProps: 'transform,position,zIndex,opacity' })
    shot.gone.forEach((ghost) => ghost.remove())
    delete grid.dataset.motion
    done()
  }
  grid.dataset.motion = 'settle'
  timeline.eventCallback('onComplete', finish)
  return finish
}

/**
 * Row settle, and a lane in or out on the Table: rows slide to their new order. The row of the cell
 * being written does not move: it is in its new place at once.
 */
export function TableMotion({
  store,
  root,
  snapshot,
}: {
  store: MatchStore
  /** The scroll area of the grid. */
  root: RefObject<HTMLElement | null>
  snapshot: Snapshot
}) {
  const before = useRef<Shot | null>(null)
  const end = useRef<(() => void) | null>(null)

  // The store tells its listeners before React draws, so this is the last look at the old order.
  useGSAP(
    () => {
      let seen = store.getState().snapshot
      const stop = store.subscribe(() => {
        const next = store.getState().snapshot
        const grid = root.current
        if (next === seen || !grid) return
        seen = next
        end.current?.()
        // A Table that is not the panel in use is not seen to settle, and costs the Scoreboard frames.
        if (grid.closest('[inert]')) return
        const rows = rowsOf(grid)
        const stays = new Set(next.standings.map((row) => row.id))
        before.current = {
          state: Flip.getState(rows, { simple: true }),
          order: rows.map((row) => row.dataset.player!),
          gone: rows.filter((row) => !stays.has(row.dataset.player!)).map((r) => ghostOf(grid, r)),
        }
      })
      return () => {
        stop()
        end.current?.()
      }
    },
    { dependencies: [store], revertOnUpdate: true },
  )

  useGSAP(
    () => {
      const shot = before.current
      const grid = root.current
      before.current = null
      if (shot && grid) end.current = slide(grid, shot, () => (end.current = null))
    },
    { dependencies: [snapshot] },
  )

  return null
}
