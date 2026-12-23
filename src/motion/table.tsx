'use client'

// Row settle, and "Column in, column out" on the Table (DESIGN.md, Effects): rows step to their new
// order, a new player's row and a new round's column open where they belong and push the others
// aside, and one that is removed closes to the left. Nothing here takes a press: what opens is
// uncovered, and what closes is a copy.
import { type RefObject, useRef } from 'react'
import type { Snapshot } from '@/match/model'
import type { MatchStore, StoreState } from '@/store/store'
import { type Box, boxOf } from './box'
import { Flip, gsap, motionTokens, useGSAP } from './setup'
import { FADE } from './timing'
import { reducedMotion } from './tokens'

const rowsOf = (grid: HTMLElement) => [
  ...grid.querySelectorAll<HTMLTableRowElement>('tbody tr[data-player]'),
]

const totalsOf = (grid: HTMLElement) => [...grid.querySelectorAll<HTMLElement>('[data-col="total"]')]

/** The cells of the rounds after `from`, heads and all. */
const cellsAfter = (grid: HTMLElement, from: number) =>
  [...grid.querySelectorAll<HTMLElement>('[data-col]')].filter(
    (cell) => Number(cell.dataset.col) > from,
  )

/** A copy that nothing takes for what it is a copy of. */
function copyOf<T extends HTMLElement>(element: T): T {
  const copy = element.cloneNode(true) as T
  for (const each of [copy, ...copy.querySelectorAll<HTMLElement>('*')]) {
    for (const name of Object.keys(each.dataset)) delete each.dataset[name]
  }
  return copy
}

/** A block beside the grid, over `area` of the screen. */
function ghost(grid: HTMLElement, area: { left: number; top: number; width: number }) {
  const element = document.createElement('div')
  const from = grid.parentElement!.getBoundingClientRect()
  element.className = 'row-ghost'
  element.inert = true
  element.setAttribute('aria-hidden', 'true')
  element.style.left = `${area.left - from.left}px`
  element.style.top = `${area.top - from.top}px`
  element.style.width = `${area.width}px`
  return element
}

/** A copy of a row, where the row was. */
function rowGhost(grid: HTMLElement, row: HTMLTableRowElement): HTMLElement {
  const table = grid.querySelector('table')!.cloneNode(false) as HTMLTableElement
  table.append(document.createElement('tbody'))
  table.tBodies[0].append(copyOf(row))
  const { left } = grid.getBoundingClientRect()
  const { top } = row.getBoundingClientRect()
  const element = ghost(grid, { left, top, width: grid.clientWidth })
  element.append(table)
  return element
}

/** A copy of what is in view of the rounds after `from`, or nothing where none of it is. */
function columnGhost(grid: HTMLElement, from: number): HTMLElement | null {
  const view = grid.getBoundingClientRect()
  const cells = cellsAfter(grid, from)
    .map((cell) => ({ cell, box: cell.getBoundingClientRect() }))
    .filter(
      ({ box }) =>
        box.right > view.left && box.left < view.right && box.top < view.bottom && box.width > 0,
    )
  if (!cells.length) return null
  const left = Math.min(...cells.map(({ box }) => box.left))
  const top = Math.min(...cells.map(({ box }) => box.top))
  const right = Math.min(view.right, Math.max(...cells.map(({ box }) => box.right)))
  const bottom = Math.min(view.bottom, Math.max(...cells.map(({ box }) => box.bottom)))
  const element = ghost(grid, { left, top, width: right - left })
  element.style.height = `${bottom - top}px`
  for (const { cell, box } of cells) {
    const copy = copyOf(cell.firstElementChild as HTMLElement)
    copy.classList.add('cell-copy')
    copy.style.left = `${box.left - left}px`
    copy.style.top = `${box.top - top}px`
    copy.style.width = `${box.width}px`
    element.append(copy)
  }
  return element
}

/** A block of the field over what is new, which draws off to the right. It takes no press. */
function cover(grid: HTMLElement, box: Box, over: 'head' | 'rows'): HTMLElement {
  const element = grid.appendChild(document.createElement('div'))
  element.className = 'open-cover'
  element.dataset.over = over
  element.setAttribute('aria-hidden', 'true')
  Object.assign(element.style, {
    left: `${box.x}px`,
    top: `${box.y}px`,
    width: `${box.w}px`,
    height: `${box.h}px`,
  })
  return element
}

/** The table as it was drawn last. `order` holds the players as their rows stood, top down. */
type Shot = {
  state: Flip.FlipState
  order: string[]
  rounds: number
  /** Where each cell of the total column stood. */
  totals: number[]
  height: number
  gone: HTMLElement[]
}

function shoot(grid: HTMLElement, next: StoreState, rounds: number): Shot {
  const rows = rowsOf(grid)
  const stays = new Set(next.snapshot.standings.map((row) => row.id))
  const gone = rows.filter((row) => !stays.has(row.dataset.player!)).map((r) => rowGhost(grid, r))
  const columns = next.match.roundCount < rounds && columnGhost(grid, next.match.roundCount)
  return {
    state: Flip.getState(grid.querySelectorAll('tbody tr'), { simple: true }),
    order: rows.map((row) => row.dataset.player!),
    rounds,
    totals: totalsOf(grid).map((cell) => cell.getBoundingClientRect().left),
    height: grid.offsetHeight,
    gone: columns ? [...gone, columns] : gone,
  }
}

/** Plays from the captured table to the one on the screen. Returns what takes it to its end. */
function play(grid: HTMLElement, shot: Shot, rounds: number, done: () => void): () => void {
  const { step } = motionTokens()
  const rows = rowsOf(grid)
  const add = grid.querySelector<HTMLElement>('tbody tr[data-add]')
  // The row of the cell being written does not move: it is in its new place at once.
  const written = document.activeElement?.closest('tr')
  const was = (row: HTMLElement) => shot.order.indexOf(row.dataset.player!)
  const reordered = rows.map((row) => row.dataset.player).join() !== shot.order.join()
  const joined = rows.filter((row) => was(row) < 0)
  const newCells = cellsAfter(grid, shot.rounds)
  const totals = totalsOf(grid)
  const shifted = totals.map((cell, i) => shot.totals[i] - cell.getBoundingClientRect().left)

  const timeline = gsap.timeline()
  const covers: HTMLElement[] = []
  const timing = { duration: step, ease: 'salip-step' }
  const open = (box: Box, over: 'head' | 'rows') => {
    const element = cover(grid, box, over)
    covers.push(element)
    timeline.fromTo(
      element,
      { clipPath: 'inset(0% 0% 0% 0%)' },
      { clipPath: 'inset(0% 0% 0% 100%)', ...timing },
      0,
    )
  }

  if (reducedMotion()) {
    const changed = reordered ? rows.filter((row) => row !== written) : []
    if (changed.length || newCells.length) {
      timeline.fromTo([...changed, ...newCells], { opacity: 0 }, { opacity: 1, duration: FADE })
    }
  } else {
    if (reordered) {
      // A row that climbs lies above those it passes, and the row being written above all of them,
      // under the header. A new one lies under its cover.
      rows.forEach((row) => {
        const climbs = was(row) > rows.indexOf(row)
        const zIndex = row === written ? 15 : was(row) < 0 ? 1 : climbs ? 7 : 6
        gsap.set(row, { position: 'relative', zIndex })
      })
      // Over the cover of a new row, which "Add player" leaves as it steps down.
      if (add) gsap.set(add, { position: 'relative', zIndex: 6 })
      const moving = [...rows.filter((row) => row !== written && was(row) >= 0), ...(add ? [add] : [])]
      timeline.add(Flip.from(shot.state, { targets: moving, simple: true, ...timing }), 0)
    }
    for (const row of joined) open(boxOf(row, grid), 'rows')
    for (const element of shot.gone) {
      grid.parentElement!.append(element)
      // Scrolled as the grid is, so that the columns that stay do so in a copied row too.
      if (element.querySelector('table')) element.scrollLeft = grid.scrollLeft
      timeline.fromTo(
        element,
        { clipPath: 'inset(0% 0% 0% 0%)' },
        { clipPath: 'inset(0% 100% 0% 0%)', ...timing },
        0,
      )
    }
    if (rounds > shot.rounds) {
      const heads = newCells.filter((cell) => cell.tagName === 'TH').map((c) => boxOf(c, grid))
      const table = grid.querySelector('table')!
      if (heads.length) {
        const x = heads[0].x
        const w = heads.at(-1)!.x + heads.at(-1)!.w - x
        const head = heads[0].h
        open({ x, y: table.offsetTop, w, h: head }, 'head')
        open({ x, y: table.offsetTop + head, w, h: table.offsetHeight - head }, 'rows')
      }
    }
    // The total steps aside for a round that comes, and follows one that goes.
    if (rounds !== shot.rounds && shifted.some(Boolean)) {
      timeline.fromTo(totals, { x: (i) => shifted[i] }, { x: 0, ...timing }, 0)
    }
  }

  // The rows that move up are still below the table's new end: the grid keeps its height until they
  // are in place, or it would cut them off and scroll.
  if (shot.gone.length) grid.style.minHeight = `${shot.height}px`

  const finish = () => {
    timeline.progress(1).kill()
    grid.style.minHeight = ''
    gsap.set(grid.querySelectorAll('tbody tr, [data-col]'), {
      clearProps: 'transform,position,zIndex,opacity',
    })
    for (const element of [...covers, ...shot.gone]) element.remove()
    delete grid.dataset.motion
    done()
  }
  grid.dataset.motion = 'settle'
  timeline.eventCallback('onComplete', finish)
  // Nothing moved, as where only a name changed.
  if (!timeline.duration()) finish()
  return finish
}

export function TableMotion({
  store,
  root,
  snapshot,
  rounds,
}: {
  store: MatchStore
  /** The scroll area of the grid. */
  root: RefObject<HTMLElement | null>
  snapshot: Snapshot
  rounds: number
}) {
  const before = useRef<Shot | null>(null)
  const end = useRef<(() => void) | null>(null)

  // The store tells its listeners before React draws, so this is the last look at the old table.
  useGSAP(
    () => {
      let seen = store.getState()
      const stop = store.subscribe(() => {
        const last = seen
        const next = (seen = store.getState())
        const grid = root.current
        const redrawn =
          next.snapshot !== last.snapshot || next.match.roundCount !== last.match.roundCount
        if (!redrawn || !grid) return
        end.current?.()
        // A Table that is not the panel in view is not seen to change, and costs frames.
        if (grid.closest('[inert]') || getComputedStyle(grid).visibility === 'hidden') return
        before.current = shoot(grid, next, last.match.roundCount)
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
      if (shot && grid) end.current = play(grid, shot, rounds, () => (end.current = null))
    },
    { dependencies: [snapshot, rounds] },
  )

  return null
}
