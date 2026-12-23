'use client'

// Row settle, "Player in, player out", and the rounds that open and close on the board (DESIGN.md,
// Effects): the accent sweeps through the rows that got a score, the climbing rows come forward and
// pass over the others, a new player's row opens at its place, and one that is removed flips shut.
// Nothing here takes a press: what closes is a copy.
import { type RefObject, useRef } from 'react'
import type { Match, Snapshot } from '@/match/model'
import type { MatchStore, StoreState } from '@/store/store'
import { Flip, gsap, motionTokens, useGSAP } from './setup'
import { FADE } from './timing'
import { reducedMotion } from './tokens'

/**
 * The times of a row settle beside the tokens, in seconds: it takes 0.7 in all. The block reaches the
 * far end of a row in SWEPT and has left it in twice that, as the stylesheet plays it.
 */
const SWEPT = 0.25
const PASS_AT = 0.4

const rowsOf = (board: HTMLElement) => [
  ...board.querySelectorAll<HTMLTableRowElement>('tbody tr[data-player]'),
]

/** The cells of the rounds after `from`, heads and all. */
const cellsAfter = (board: HTMLElement, from: number) =>
  [...board.querySelectorAll<HTMLElement>('[data-part="score"][data-col]')].filter(
    (cell) => Number(cell.dataset.col) > from,
  )

const scoresOf = (match: Match) =>
  new Map(match.players.map((player) => [player.id, player.scores.join()]))

/** A copy that nothing takes for what it is a copy of: it keeps only what it is styled by. */
function copyOf<T extends HTMLElement>(element: T): T {
  const copy = element.cloneNode(true) as T
  for (const each of [copy, ...copy.querySelectorAll<HTMLElement>('*')]) {
    for (const name of ['player', 'round', 'col', 'name', 'rank', 'total', 'distance']) {
      delete each.dataset[name]
    }
    each.removeAttribute('id')
    each.removeAttribute('aria-label')
  }
  return copy
}

/** A block beside the board, over `area` of the screen. */
function ghost(board: HTMLElement, area: { left: number; top: number; width: number }) {
  const element = document.createElement('div')
  const from = board.parentElement!.getBoundingClientRect()
  element.className = 'board-ghost'
  element.inert = true
  element.setAttribute('aria-hidden', 'true')
  element.style.left = `${area.left - from.left}px`
  element.style.top = `${area.top - from.top}px`
  element.style.width = `${area.width}px`
  return element
}

/** A copy of `cells` as one row of the board's own kind, each cell as wide as it was. */
function rowOf(board: HTMLElement, row: HTMLTableRowElement, cells: HTMLTableCellElement[]) {
  const table = board.querySelector('table')!.cloneNode(false) as HTMLTableElement
  // The share of the board's height that a row takes cannot be had outside it.
  table.style.setProperty('--row', `${row.offsetHeight}px`)
  const body = table.appendChild(document.createElement('tbody'))
  const copied = body.appendChild(copyOf(row.cloneNode(false) as HTMLTableRowElement))
  let width = 0
  for (const cell of cells) {
    const copy = copied.appendChild(copyOf(cell))
    copy.style.width = `${cell.offsetWidth}px`
    copy.style.height = `${cell.offsetHeight}px`
    width += cell.offsetWidth
  }
  table.style.width = `${width}px`
  return table
}

/**
 * Has the words in `element` drawn by the stylesheet, as those of a flap are: the copy lies inside
 * the row, which goes on holding each of its words once.
 */
function drawWords(element: HTMLElement) {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
  const words: Text[] = []
  while (walker.nextNode()) words.push(walker.currentNode as Text)
  for (const word of words) {
    const drawn = document.createElement('span')
    drawn.dataset.ch = word.data
    word.replaceWith(drawn)
  }
}

/**
 * The block of the accent that crosses `row`: a copy of the row as it looks on the accent, seen
 * through a window of the row's own width that passes over it. It lies inside the row, so that it
 * goes where the row goes, and the compositor moves it: nothing is styled or painted anew while it
 * runs, however many rows got a score. Returns what appends it, so that all rows are read before
 * any is written to.
 */
function sweepOf(board: HTMLElement, row: HTMLTableRowElement): () => HTMLElement {
  const view = board.getBoundingClientRect()
  const rank = row.cells[0]
  const name = row.querySelector('[data-part="name"]')!.getBoundingClientRect()
  const total = row.querySelector('[data-part="total"]')!.getBoundingClientRect()
  // The rounds in view lie between the name and the total, which stay.
  const cells = [...row.cells].filter((cell) => {
    if (cell.dataset.part !== 'score') return true
    const { left, width } = cell.getBoundingClientRect()
    return left + width / 2 > name.right && left + width / 2 < total.left
  })
  const table = rowOf(board, row, cells)
  table.tBodies[0].rows[0].dataset.lead = ''
  // The copy shows what the figures have come to: the flaps flip under it, in the row itself, and
  // a second set of them would cost every frame as much again.
  for (const flap of table.querySelectorAll('.flap-over')) flap.remove()
  for (const flap of table.querySelectorAll<HTMLElement>('[data-falling]')) {
    delete flap.dataset.falling
  }
  drawWords(table)

  const clip = document.createElement('div')
  clip.className = 'row-sweep'
  clip.inert = true
  clip.setAttribute('aria-hidden', 'true')
  clip.style.width = `${board.clientWidth}px`
  // A pixel more than the row at either edge, as the stylesheet draws it.
  clip.style.height = `${row.offsetHeight + 2}px`
  // Where the row begins, seen from its rank, which it is put in.
  clip.style.left = `${view.left - rank.getBoundingClientRect().left}px`
  const through = clip.appendChild(document.createElement('div'))
  through.appendChild(document.createElement('div')).append(table)
  return () => rank.appendChild(clip)
}

/** A copy of a row, where the row was. */
function rowGhost(board: HTMLElement, row: HTMLTableRowElement): HTMLElement {
  const { left } = board.getBoundingClientRect()
  const { top } = row.getBoundingClientRect()
  const element = ghost(board, { left, top, width: board.clientWidth })
  element.append(rowOf(board, row, [...row.cells]))
  return element
}

/** A copy of what is in view of the rounds after `from`, or nothing where none of it is. */
function columnGhost(board: HTMLElement, from: number): HTMLElement | null {
  const view = board.getBoundingClientRect()
  const rows = rowsOf(board)
  const inView = (cell: HTMLElement) => {
    const box = cell.getBoundingClientRect()
    return box.right > view.left && box.left < view.right && box.width > 0
  }
  const columns = rows.map((row) =>
    [...row.cells].filter((cell) => Number(cell.dataset.col) > from && inView(cell)),
  )
  const first = columns[0]?.[0]
  if (!first) return null
  const { left } = first.getBoundingClientRect()
  const { top } = rows[0].getBoundingClientRect()
  const element = ghost(board, { left, top, width: view.right - left })
  rows.forEach((row, i) => element.append(rowOf(board, row, columns[i])))
  return element
}

/** The board as it was drawn last. `order` holds the players as their rows stood, top down. */
type Shot = {
  state: Flip.FlipState
  order: string[]
  rounds: number
  /** How far the board was scrolled sideways. */
  left: number
  /** The players who got a score since the last settle. */
  scored: Set<string>
  gone: HTMLElement[]
}

/** Plays from the captured board to the one on the screen. Returns what takes it to its end. */
function play(board: HTMLElement, shot: Shot, rounds: number, done: () => void): () => void {
  const { step } = motionTokens()
  const rows = rowsOf(board)
  const add = board.querySelector<HTMLElement>('tbody tr[data-add]')
  const was = (row: HTMLElement) => shot.order.indexOf(row.dataset.player!)
  const reordered = rows.map((row) => row.dataset.player).join() !== shot.order.join()
  const joined = rows.filter((row) => was(row) < 0)
  const newCells = cellsAfter(board, shot.rounds)

  const timeline = gsap.timeline()
  const timing = { duration: step, ease: 'salip-step' }
  const swept: HTMLTableRowElement[] = []
  const sweeps: HTMLElement[] = []
  /** What a tween styles, which is cleared at the end. Nothing else is read for it. */
  const styled = new Set<HTMLElement>()

  if (reducedMotion()) {
    const changed = reordered || shot.scored.size ? rows : joined
    if (changed.length || newCells.length) {
      const faded = [...changed, ...newCells]
      faded.forEach((element) => styled.add(element))
      timeline.fromTo(faded, { opacity: 0 }, { opacity: 1, duration: FADE })
    }
  } else {
    // The accent crosses each row that got a score, from left to right. What is accent already has
    // nothing to show of it. Everything is read here, before the first of it is written.
    swept.push(
      ...rows.filter(
        (row) =>
          shot.scored.has(row.dataset.player!) && was(row) >= 0 && row.dataset.lead === undefined,
      ),
    )
    const append = swept.map((row) => sweepOf(board, row))
    swept.forEach((row, i) => {
      row.dataset.sweep = ''
      sweeps.push(append[i]())
    })
    // As long as the sweep, which the stylesheet plays.
    if (swept.length) timeline.to({}, { duration: PASS_AT + step }, 0)
    if (reordered) {
      const climbers = rows.filter((row) => was(row) > rows.indexOf(row))
      // A row that climbs lies above those it passes. Said by attributes, which the stylesheet
      // reads: GSAP would read each row's style before it wrote it.
      board.dataset.passing = ''
      for (const row of climbers) row.dataset.climbs = ''
      const moving = rows.filter((row) => was(row) >= 0)
      for (const row of [...moving, ...(add ? [add] : [])]) styled.add(row)
      const at = swept.length ? PASS_AT : 0
      // A round that came into view has scrolled the board sideways, and the rows move only up and
      // down: measured with the board where it stood, they leave its columns where those are.
      const { scrollLeft } = board
      board.scrollLeft = shot.left
      timeline.add(Flip.from(shot.state, { targets: moving, simple: true, ...timing }), at)
      // The empty row is the last one. Where the rows have grown taller, at its new size in its old
      // place it would stick out below the board, which would then scroll: it takes its size on
      // the way.
      if (add) {
        const grows = { targets: add, simple: true, scale: true, ...timing }
        timeline.add(Flip.from(shot.state, grows), at)
      }
      board.scrollLeft = scrollLeft
      if (climbers.length) {
        // Larger upwards and downwards only: a row is as wide as the board, which would cut it.
        const forward = { duration: step / 2, ease: 'salip-step', yoyo: true, repeat: 1 }
        timeline.fromTo(climbers, { scaleY: 1 }, { scaleY: 1.08, ...forward }, at)
      }
    }
    if (joined.length) {
      joined.forEach((row) => styled.add(row))
      timeline.fromTo(joined, { scaleY: 0 }, { scaleY: 1, ...timing }, 0)
    }
    for (const element of shot.gone) {
      board.parentElement!.append(element)
      // Scrolled as the board is, so that the columns that stay do so in a copied row too.
      element.scrollLeft = board.scrollLeft
      const shut = element.dataset.rounds
        ? { clipPath: 'inset(0% 100% 0% 0%)' }
        : { scaleY: 0 }
      timeline.to(element, { ...shut, ...timing }, 0)
    }
    if (rounds > shot.rounds) {
      newCells.forEach((cell) => styled.add(cell))
      timeline.fromTo(
        newCells,
        { clipPath: 'inset(0% 100% 0% 0%)' },
        { clipPath: 'inset(0% 0% 0% 0%)', ...timing },
        0,
      )
    }
  }

  const finish = () => {
    timeline.progress(1).kill()
    if (styled.size) gsap.set([...styled], { clearProps: 'transform,opacity,clipPath' })
    for (const sweep of sweeps) sweep.remove()
    for (const row of swept) delete row.dataset.sweep
    for (const row of rows) delete row.dataset.climbs
    for (const element of shot.gone) element.remove()
    delete board.dataset.passing
    delete board.dataset.motion
    done()
  }
  board.dataset.motion = 'settle'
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
  /** The scroll area of the board. */
  root: RefObject<HTMLElement | null>
  snapshot: Snapshot
  rounds: number
}) {
  const before = useRef<Shot | null>(null)
  const end = useRef<(() => void) | null>(null)

  // The store tells its listeners before React draws, so this is the last look at the old board.
  useGSAP(
    () => {
      let seen = store.getState()
      let settled = scoresOf(seen.match)
      const shoot = (board: HTMLElement, next: StoreState, was: StoreState): Shot => {
        const rows = rowsOf(board)
        const stays = new Set(next.snapshot.standings.map((row) => row.id))
        const gone = rows
          .filter((row) => !stays.has(row.dataset.player!))
          .map((row) => rowGhost(board, row))
        const columns =
          next.match.roundCount < was.match.roundCount &&
          columnGhost(board, next.match.roundCount)
        if (columns) columns.dataset.rounds = 'true'
        const scored = new Set(
          next.match.players
            .filter(
              (player) => next.settles !== was.settles && settled.has(player.id) &&
                settled.get(player.id) !== player.scores.join(),
            )
            .map((player) => player.id),
        )
        return {
          state: Flip.getState(board.querySelectorAll('tbody tr'), { simple: true }),
          order: rows.map((row) => row.dataset.player!),
          rounds: was.match.roundCount,
          left: board.scrollLeft,
          scored,
          gone: columns ? [...gone, columns] : gone,
        }
      }
      const stop = store.subscribe(() => {
        const was = seen
        const next = (seen = store.getState())
        const redrawn =
          next.snapshot !== was.snapshot || next.match.roundCount !== was.match.roundCount
        if (!redrawn) return
        const board = root.current
        end.current?.()
        // A board that is not seen to change costs frames and nothing else.
        const unseen =
          !board || board.dataset.still !== undefined || board.closest('[inert]') !== null
        if (!unseen) before.current = shoot(board, next, was)
        settled = scoresOf(next.match)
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
      const board = root.current
      before.current = null
      if (shot && board) end.current = play(board, shot, rounds, () => (end.current = null))
    },
    { dependencies: [snapshot, rounds] },
  )

  return null
}
