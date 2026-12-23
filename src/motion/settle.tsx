'use client'

// Overtake, leader takeover, and player in and out (DESIGN.md, Effects): the way from the picture
// before to the one after, played on a stage that lies over both. The blocks belong to the places
// and stand still; the lines of the players move over them.
import { type RefObject, useLayoutEffect, useRef } from 'react'
import type { Snapshot } from '@/match/model'
import { formatScore } from '@/match/standings'
import { planSettle } from './plan'
import { gsap, motionTokens, useGSAP } from './setup'
import {
  type Drawn,
  differs,
  drawLine,
  drawPane,
  fillPane,
  measure,
  originOf,
  type Pane,
  partOf,
  PARTS,
  type PartName,
  placePane,
  rollFigures,
  type Shape,
  shapeOf,
} from './stage'
import { advancesOf, graphemes } from './text'
import { BEATS } from './timing'

/** A climber's block against the others: a tenth larger. */
const LIFT = 0.1
/** How far the letters of a climber narrow with its speed, and those of a pushed player. */
const NARROWED = 0.34
const PRESSED = 0.22
/** A climber's letters begin to widen again this far into its way, so that they arrive wide. */
const RELEASE = 0.7

/** What one player's line is doing, in every drawing of it. */
type Player = {
  /** The block it is over, or its own. */
  x: number
  w: number
  inset: number
  /** How far it has taken the size it has after. */
  k: number
  /** Narrowed by its own speed, and pressed by a push: 0 to 1. */
  narrow: number
  push: number
  shapes: Partial<Record<PartName, Shape>>
}

/** A pane that fills with its coming ground, and, for a climber's, comes forward. */
type Block = { pane: Pane; fill: number; z: number }

type Copy = { player: Player; holder: HTMLElement; offset: () => number }

const figure = (rank: number | null) => (rank === null ? '' : String(rank))

/** A settle that stands ready: unseen, then over the board, then in motion. */
type Staged = { show(): void; play(): void; remove(): void }

/** Draws the stage of one settle on `board`, unseen. None where there is nothing to draw it on. */
function stageSettle(
  board: HTMLElement,
  from: Snapshot,
  to: Snapshot,
  done: () => void,
): Staged | null {
  const before = board.querySelector<HTMLElement>(':scope > .before > .blocks')
  const after = board.querySelector<HTMLElement>(':scope > .blocks')
  // Zoomed in past what fits, the blocks scroll, and nothing is drawn over them.
  if (!before || !after || after.scrollWidth > after.clientWidth + 1) return null
  const tokens = motionTokens()
  const { quick, step, travel } = tokens
  const origin = board.getBoundingClientRect()
  const was = measure(before, origin)
  const is = measure(after, origin)
  const reshaped = [...is].some(([id, drawn]) => was.has(id) && differs(was.get(id)!, drawn))
  const plan = planSettle(from, to, { step, travel, reshaped })
  const setChanged = plan.joined.length > 0 || plan.left.length > 0
  const rows = (snapshot: Snapshot) => new Map(snapshot.standings.map((row) => [row.id, row]))
  const [old, now] = [rows(from), rows(to)]
  const climbs = new Map(plan.climbers.map((move, order) => [move.id, { ...move, order }]))
  const pushes = new Map(plan.pushed.map((move) => [move.id, move]))

  const stage = board.appendChild(document.createElement('div'))
  stage.className = 'stage'
  stage.setAttribute('aria-hidden', 'true')
  stage.inert = true
  // Unseen while it is drawn: laid out in this frame, and painted in one of its own. Not by
  // `visibility`, which is inherited: all of it would be styled anew as it shows.
  stage.style.opacity = '0'

  const players = new Map<string, Player>()
  const copies: Copy[] = []
  const blocks: Block[] = []
  /** The panes that change their place or width as they go. */
  const moving: { block: Block; player: Player }[] = []

  const playerOf = (id: string) => {
    const start = was.get(id) ?? is.get(id)!
    const [a, b] = [was.get(id), is.get(id)]
    const shapes: Player['shapes'] = {}
    for (const part of PARTS) {
      const shape = a && b && plan.shape && shapeOf(part, a, b)
      if (shape) shapes[part] = shape
    }
    const { x, w, inset } = start
    const player: Player = { x, w, inset, k: 0, narrow: 0, push: 0, shapes }
    players.set(id, player)
    return player
  }

  const addBlock = (pane: Pane) => {
    const block = { pane, fill: 0, z: 0 }
    blocks.push(block)
    return block
  }

  /** A line on every ground that a pane shows. `squeezed` where its letters change on the way. */
  const draw = (
    pane: Pane,
    player: Player,
    drawn: Drawn,
    offset: () => number,
    squeezed = false,
  ) => {
    for (const layer of pane.layers) {
      const holder = drawLine(drawn, layer)
      for (const part of PARTS) {
        const element = partOf(holder, part)
        if (!element) continue
        element.style.transformOrigin = originOf(part)
        // Letters that change width on the way are drawn once and stretched as a picture: drawn
        // anew at every frame, type of this size is what a phone cannot keep up with.
        if (squeezed) element.style.willChange = 'transform'
      }
      copies.push({ player, holder, offset })
    }
  }

  const grounds = (drawn: Drawn[]) =>
    drawn.map(({ ground }, i) => ({
      ground,
      divided: ground === 'accent' && drawn[i - 1]?.ground === 'accent',
    }))
  const inOrder = (map: Map<string, Drawn>, snapshot: Snapshot) =>
    snapshot.standings.map((row) => map.get(row.id)!)

  if (setChanged) {
    // Every player keeps its own block, which moves and changes its width; one opens or closes.
    const oldOrder = [...old.keys()]
    const newOrder = [...now.keys()]
    const gapAfter = (order: string[], id: string, among: Map<string, Drawn>) => {
      const earlier = order.slice(0, order.indexOf(id)).reverse()
      const neighbour = earlier.map((other) => among.get(other)).find(Boolean)
      return { x: neighbour ? neighbour.x + neighbour.w : 0, w: 0 }
    }
    const [grey, coming] = [inOrder(was, from), inOrder(is, to)]
    const [oldGrounds, newGrounds] = [grounds(grey), grounds(coming)]
    for (const id of [...newOrder, ...plan.left]) {
      const [a, b] = [was.get(id), is.get(id)]
      const player = playerOf(id)
      const start = a ?? gapAfter(newOrder, id, was)
      const end = b ?? gapAfter(oldOrder, id, is)
      Object.assign(player, { x: start.x, w: start.w })
      const first = oldGrounds[oldOrder.indexOf(id)] ?? newGrounds[newOrder.indexOf(id)]
      const last = newGrounds[newOrder.indexOf(id)] ?? first
      const pane = drawPane(stage, Math.max(start.w, end.w) + 2, first, last)
      const block = addBlock(pane)
      moving.push({ block, player })
      const drawn = (b ?? a)!
      draw(pane, player, drawn, () => (player.w - drawn.width) / 2, !!plan.shape)
    }
  } else {
    // The places stand, each with its ground. A line is drawn on every place that it crosses.
    const coming = inOrder(is, to)
    const [oldGrounds, newGrounds] = [grounds(inOrder(was, from)), grounds(coming)]
    const places = coming.map(({ x, w }, i) => {
      const pane = drawPane(stage, w, oldGrounds[i], newGrounds[i])
      placePane(pane, x, w)
      return { pane, x, block: addBlock(pane) }
    })
    for (const [place, row] of to.standings.entries()) {
      const id = row.id
      const [a, b] = [was.get(id)!, is.get(id)!]
      const player = playerOf(id)
      const climb = climbs.get(id)
      if (climb) continue
      const earlier = from.standings.findIndex((other) => other.id === id)
      for (let at = Math.min(earlier, place); at <= Math.max(earlier, place); at++) {
        const { pane, x } = places[at]
        const squeezed = pushes.has(id) || !!plan.shape
        draw(pane, player, b ?? a, () => player.x + player.inset - x, squeezed)
      }
    }
    // A climber has a block of its own, above the rest: the longest climb on top.
    for (const [id, climb] of climbs) {
      const player = players.get(id)!
      const [a, b] = [was.get(id)!, is.get(id)!]
      const pane = drawPane(stage, Math.max(a.w, b.w), oldGrounds[climb.from], newGrounds[climb.to])
      pane.outer.style.zIndex = String(10 + climbs.size - climb.order)
      const block = addBlock(pane)
      moving.push({ block, player })
      draw(pane, player, b, () => player.inset, true)
    }
  }

  // GSAP drives numbers only, and everything on the stage is written from them here: asked to move
  // an element itself, it first reads its styles, which lays the page out again between two writes.
  const timeline = gsap.timeline({ paused: true, onUpdate: render, onComplete: done })
  const writes: (() => void)[] = []
  /** `write` gets the way from 0 to 1, at every frame on which it has moved. */
  const drive = (at: number, duration: number, ease: string, write: (way: number) => void) => {
    const to = { way: 0 }
    let written = -1
    timeline.to(to, { way: 1, duration, ease }, at)
    writes.push(() => to.way !== written && write((written = to.way)))
  }

  function render() {
    for (const { block, player } of moving) {
      placePane(block.pane, player.x, player.w, 1 + LIFT * block.z)
      const shown = block.z > 0.01 ? 'visible' : 'hidden'
      for (const edge of block.pane.edges) edge.style.visibility = shown
    }
    for (const { pane, fill } of blocks) fillPane(pane, fill)
    for (const { player, holder, offset } of copies) {
      holder.style.transform = `translate3d(${offset()}px,0,0)`
      const { k, narrow, push, shapes } = player
      const along = 1 - NARROWED * narrow - PRESSED * push
      for (const part of PARTS) {
        const element = partOf(holder, part)
        if (!element) continue
        const { dx, dy, sx, sy } = shapes[part] ?? { dx: 0, dy: 0, sx: 1, sy: 1 }
        const rest = 1 - k
        element.style.transform = `translate(${dx * rest}px,${dy * rest}px) scale(${(sx + (1 - sx) * k) * along},${sy + (1 - sy) * k})`
      }
    }
    for (const write of writes) write()
  }

  /** The strips of one part in every drawing of a player, moved together. */
  const roll = (
    id: string,
    part: PartName,
    values: [string, string],
    up: boolean,
    at: number,
    duration: number,
  ) => {
    const player = players.get(id)!
    for (const copy of copies.filter((copy) => copy.player === player)) {
      const element = partOf(copy.holder, part)
      if (!element) continue
      // A total ends at the top of its block, so its last figure is the one that stays put.
      const inside = element.querySelector<HTMLElement>(':scope > [data-total]') ?? element
      const strips = rollFigures(inside, ...values, up, part === 'total' ? 'end' : 'start')
      const apart = Math.min(0.04, 0.2 / Math.max(1, strips.length - 1))
      for (const { strip, order } of strips) {
        drive(at + apart * order, duration - apart * (strips.length - 1), 'salip-step', (way) => {
          strip.style.transform = `translate3d(${(up ? 100 : -100) * way}%,0,0)`
        })
      }
    }
  }

  if (plan.roll) {
    for (const id of plan.rolled) {
      const [a, b] = [old.get(id)!.total, now.get(id)!.total]
      roll(id, 'total', [formatScore(a), formatScore(b)], b > a, plan.roll.at, plan.roll.duration)
    }
  }

  // A rank rolls as its player arrives.
  for (const id of plan.ranked) {
    const [a, b] = [old.get(id)!.rank, now.get(id)!.rank]
    const climb = climbs.get(id)
    const at = climb
      ? climb.at + travel - step
      : (pushes.get(id)?.at ?? (plan.roll ? BEATS.lead : 0))
    roll(id, 'rank', [figure(a), figure(b)], (b ?? 0) > (a ?? 0), at, step)
  }

  // A new name runs in letter by letter.
  if (plan.shape) {
    for (const id of plan.renamed) {
      const player = players.get(id)!
      for (const copy of copies.filter((copy) => copy.player === player)) {
        const name = copy.holder.querySelector<HTMLElement>('[data-name]')!
        const said = graphemes(name.textContent!)
        const advances = advancesOf(name, said)
        const letters = said.map((letter, i) => {
          const span = document.createElement('span')
          span.dataset.ch = letter
          if (advances[i]) span.style.inlineSize = `${advances[i]}px`
          return span
        })
        name.replaceChildren(...letters)
        letters.forEach((letter, i) => {
          drive(plan.shape!.at + i * BEATS.letters, step, 'salip-step', (way) => {
            letter.style.transform = `translate3d(${-100 * (1 - way)}%,0,0)`
          })
        })
      }
    }
    for (const player of players.values()) {
      timeline.to(player, { k: 1, duration: plan.shape.duration, ease: 'salip-travel' }, plan.shape.at)
    }
  }

  for (const [id, { at }] of climbs) {
    const player = players.get(id)!
    const { block } = moving.find((each) => each.player === player)!
    const end = is.get(id)!
    timeline
      // It comes forward, shoots over the others, and stops hard.
      .to(block, { z: 1, duration: quick, ease: 'salip-quick' }, at)
      .to(player, { x: end.x, w: end.w, inset: end.inset, duration: travel, ease: 'salip-travel' }, at)
      .to(player, { narrow: 1, duration: quick, ease: 'salip-quick' }, at)
      .to(player, { narrow: 0, duration: quick, ease: 'salip-quick' }, at + travel * RELEASE)
      .to(block, { z: 0, duration: quick, ease: 'salip-quick' }, at + travel - quick)
    // Its block becomes the one of its new place, the accent filling it as it stops.
    timeline.to(block, { fill: 1, duration: step, ease: 'salip-step' }, at + (travel * 2) / 3)
  }

  for (const [id, { at }] of pushes) {
    const end = is.get(id)!
    const player = players.get(id)!
    timeline.to(player, { x: end.x, w: end.w, inset: end.inset, duration: step, ease: 'salip-step' }, at)
    drive(at, step, 'none', (way) => (player.push = Math.sin(Math.PI * way)))
  }

  if (setChanged && plan.pass) {
    for (const [id, player] of players) {
      const end = is.get(id)
      const gone = plan.left.includes(id)
      const { block } = moving.find((each) => each.player === player)!
      const target = gone
        ? { x: gapOf(id), w: 0 }
        : { x: end!.x, w: end!.w, inset: end!.inset }
      timeline.to(
        player,
        { ...target, duration: plan.pass.duration, ease: 'salip-step' },
        plan.pass.at,
      )
      if (plan.fill !== null) {
        timeline.to(block, { fill: 1, duration: step, ease: 'salip-step' }, plan.fill)
      }
    }
  } else if (plan.fill !== null) {
    // The places that stand fill with their new ground.
    for (const block of blocks) {
      if (moving.some((each) => each.block === block)) continue
      timeline.to(block, { fill: 1, duration: step, ease: 'salip-step' }, plan.fill)
    }
  }

  /** Where the block of one who leaves closes: after the one that stood before it. */
  function gapOf(id: string) {
    const order = from.standings.map((row) => row.id)
    const earlier = order.slice(0, order.indexOf(id)).reverse()
    const neighbour = earlier.map((other) => is.get(other)).find(Boolean)
    return neighbour ? neighbour.x + neighbour.w : 0
  }

  // As long as the plan says, also where all that remains is to hold still.
  timeline.set({}, {}, plan.duration)
  render()
  return {
    show() {
      stage.style.opacity = ''
      board.dataset.staged = ''
    },
    play: () => void timeline.play(),
    remove() {
      timeline.kill()
      stage.remove()
      delete board.dataset.staged
    },
  }
}

/**
 * The way from `from`, which the Scoreboard draws as a picture over itself, to `to`, which it draws
 * as it is. It starts once both have been fitted, and is not started while `held`.
 */
export function SettleMotion({
  board,
  from,
  to,
  held,
  onDone,
}: {
  board: RefObject<HTMLElement | null>
  from: Snapshot
  to: Snapshot
  held: boolean
  onDone: () => void
}) {
  const done = useRef(onDone)
  useLayoutEffect(() => void (done.current = onDone))

  useGSAP(
    () => {
      if (held) return
      let staged: Staged | null = null
      // A frame each to draw the stage, to paint it, and to set it going: together they are a tenth
      // of a second of a slow phone, which a settle in motion does not get over. The first is also
      // a turn later, by when what it starts from and ends at has been fitted.
      let frame = requestAnimationFrame(() => {
        staged = stageSettle(board.current!, from, to, () => done.current())
        if (!staged) return done.current()
        frame = requestAnimationFrame(() => {
          staged!.show()
          frame = requestAnimationFrame(() => staged!.play())
        })
      })
      return () => {
        cancelAnimationFrame(frame)
        staged?.remove()
      }
    },
    { dependencies: [held], revertOnUpdate: true },
  )

  return null
}
