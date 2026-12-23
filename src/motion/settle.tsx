'use client'

// Overtake, leader takeover, and column in and out (DESIGN.md, Effects): the way from the picture
// before to the one after, played on a stage that lies over both.
import { type RefObject, useLayoutEffect, useRef } from 'react'
import type { Snapshot, Standing } from '@/match/model'
import { formatScore } from '@/match/standings'
import { planSettle } from './plan'
import { gsap, motionTokens, useGSAP } from './setup'
import {
  type Card,
  type Column,
  differs,
  drawCard,
  drawLens,
  type Lens,
  measure,
  partOf,
  PARTS,
  placeCard,
  placeLens,
  reshape,
  rollFigures,
  type Reshape,
  type View,
} from './stage'
import { advancesOf, graphemes } from './text'
import { BEATS } from './timing'

/** How far a climbing column leaves the row: what lies above the ranks, so that none is cut. */
const LIFT = 16
/** A slide starts this long after the lift, and ends as long before the column is down. */
const EDGE = 0.06

type Box = { x: number; w: number }
/** The stretch of the board that a run of places covers. */
const span = (boxes: Box[]) => ({
  left: Math.min(...boxes.map(({ x }) => x)),
  right: Math.max(...boxes.map(({ x, w }) => x + w)),
})
/** A card on its way: the pass moves `pos`, the takeover adds `shift`. */
type Mover = Card & {
  pos: Box
  shift: Box
  lift: { y: number }
  shape: { k: number }
  reshapes: [string, Reshape][]
  /** Where it stands before the settle, after the pass, and at its end. */
  stops: [Box, Box, Box]
}

/** Where a column that only one picture has opens or closes: after the one before it. */
function gapAfter(order: string[], id: string, in_: Map<string, Column>): Box {
  const before = order.slice(0, order.indexOf(id)).reverse()
  const neighbour = before.map((other) => in_.get(other)).find(Boolean)
  return { x: neighbour ? neighbour.x + neighbour.w : 0, w: 0 }
}

/** How a column is dressed: its sizes as fit.ts set them, and its ground. */
const dress = ({ li }: Column) =>
  [...li.querySelectorAll<HTMLElement>('[data-rank], [data-name], [data-total]')]
    .map((element) => element.style.cssText)
    .concat(li.dataset.lead ?? '')
    .join()

const figure = (rank: number | null) => (rank === null ? '' : String(rank))

/** Plays one settle on `board`. Returns what takes the stage away again. */
function playSettle(
  board: HTMLElement,
  from: Snapshot,
  to: Snapshot,
  done: () => void,
): () => void {
  const before = board.querySelector<HTMLElement>(':scope > .before > .columns')
  const after = board.querySelector<HTMLElement>(':scope > .columns')
  // Zoomed in past what fits, the columns scroll, and nothing is drawn over them.
  if (!before || !after || after.scrollWidth > after.clientWidth + 1) {
    done()
    return () => {}
  }
  const { quick, step, travel } = motionTokens()
  const compact = window.matchMedia('(max-width: 767.98px)').matches
  const origin = board.getBoundingClientRect()
  const was = measure(before, origin)
  const is = measure(after, origin)
  const reshaped = [...is].some(([id, column]) => {
    const old = was.get(id)
    if (!old) return false
    return (
      Math.abs(old.w - column.w) > 1 ||
      PARTS.some((part) => {
        const [a, b] = [old.parts[part], column.parts[part]]
        return !!a && !!b && differs(a, b)
      })
    )
  })
  const plan = planSettle(from, to, { step, travel, reshaped })
  const setChanged = plan.joined.length > 0 || plan.left.length > 0
  const rows = (snapshot: Snapshot) => new Map(snapshot.standings.map((row) => [row.id, row]))
  const [old, now] = [rows(from), rows(to)]
  const oldOrder = [...old.keys()]
  const newOrder = [...now.keys()]
  const leads = (row: Standing | undefined) => row?.rank === 1
  const gains = (id: string) => leads(now.get(id)) && !leads(old.get(id))

  const stage = board.appendChild(document.createElement('div'))
  stage.className = 'stage'
  stage.setAttribute('aria-hidden', 'true')
  stage.inert = true
  stage.style.setProperty('--cap', after.style.getPropertyValue('--cap'))

  // Each keeps its width while they pass, unless one comes or goes.
  let edge = 0
  const passed = new Map<string, Box>()
  for (const id of newOrder) {
    const w = was.get(id)?.w ?? 0
    passed.set(id, { x: edge, w })
    edge += w
  }

  const cards = new Map<string, Mover>()
  for (const id of [...newOrder, ...plan.left]) {
    const a = was.get(id)
    const b = is.get(id)
    const start = a ?? gapAfter(newOrder, id, was)
    const end = b ?? gapAfter(oldOrder, id, is)
    const middle = setChanged ? end : passed.get(id)!
    const stops = [start, middle, end].map(({ x, w }) => ({ x, w })) as Mover['stops']
    // One that looks the same before and after is drawn once: what changes in it rolls.
    const same =
      !!a && !!b && !plan.renamed.includes(id) && Math.abs(a.w - b.w) <= 1 && dress(a) === dress(b)
    const card: Mover = {
      id,
      from: a,
      to: same ? undefined : b,
      views: [],
      max: Math.max(...stops.map((stop) => stop.w)) + 2,
      pos: { ...stops[0] },
      shift: { x: 0, w: 0 },
      lift: { y: 0 },
      shape: { k: compact ? 1 : 0 },
      reshapes: [],
      stops,
    }
    drawCard(card, stage)
    cards.set(id, card)
  }

  // The blocks of the accent, each with the cards it crosses drawn again on it.
  const lenses = (plan.take ? plan.blocks : []).map((block) => {
    const source = block.from ? cards.get(block.from)! : null
    const target = block.to ? cards.get(block.to)! : null
    // One with no column to leave or to reach comes in from the left edge, or leaves through it.
    const away = (w: number) => ({ x: -w, w })
    const start = source?.stops[0] ?? away(target!.stops[2].w)
    // A leader who leaves the match leaves the accent standing, for the next one to move under.
    const gone = !!block.from && plan.left.includes(block.from)
    const end = target?.stops[2] ?? away(start.w)
    const lens: Lens = drawLens(Math.max(start.w, end.w) + 2, stage, origin.width)
    const reach = span([...(source?.stops ?? [start]), end])
    // Every card that is under the block at some time is drawn on it, on its way past too.
    for (const card of cards.values()) {
      const { left, right } = span(card.stops)
      if (left < reach.right && right > reach.left) drawCard(card, lens.world)
    }
    const at = gone ? plan.pass!.at : plan.take!.at
    return { lens, source: gone ? null : source, start, end, at, way: { k: 0 } }
  })

  // GSAP drives numbers only, and everything on the stage is written from them here: asked to move
  // an element itself, it first reads its styles, which lays the page out again between two writes.
  const timeline = gsap.timeline({ onUpdate: render, onComplete: done })
  const writes: (() => void)[] = []
  /** `write` gets the way from 0 to 1, at every frame on which it has moved. */
  const drive = (at: number, duration: number, ease: string, write: (way: number) => void) => {
    const to = { way: 0 }
    let written = -1
    timeline.to(to, { way: 1, duration, ease }, at)
    writes.push(() => to.way !== written && write((written = to.way)))
  }
  /** `apply` happens once, when the playhead reaches `when`. */
  const turnAt = (when: number, apply: () => void) => {
    let done_ = false
    writes.push(() => {
      if (done_ || timeline.time() < when) return
      done_ = true
      apply()
    })
  }
  const show = (element: HTMLElement, shown: boolean) =>
    (element.style.visibility = shown ? 'visible' : 'hidden')
  const each = <T,>(card: Mover, get: (view: View) => T | null | undefined) =>
    card.views.map(get).filter((found): found is T => !!found)

  function render() {
    for (const card of cards.values()) {
      const { pos, shift, lift, shape, reshapes, views } = card
      placeCard(card, pos.x + shift.x, pos.w + shift.w, lift.y)
      const k = shape.k
      for (const view of views) {
        for (const [part, { dx, dy, sx, sy }] of reshapes) {
          const element = view.to && partOf(view.to, part as (typeof PARTS)[number])
          if (!element) continue
          element.style.transform = `translate(${dx * (1 - k)}px,${dy * (1 - k)}px) scale(${sx + (1 - sx) * k},${sy + (1 - sy) * k})`
        }
      }
    }
    for (const write of writes) write()
    for (const { lens, source, start, end, way } of lenses) {
      // It leaves from where its column is now, which may still be stepping aside.
      const x = source ? source.pos.x + source.shift.x : start.x
      const w = source ? source.pos.w : start.w
      placeLens(lens, x + (end.x - x) * way.k, w + (end.w - w) * way.k)
    }
  }

  // The totals roll, at the size they have. One that gets too long for it narrows on the way.
  const squeezes = new Map<string, number>()
  if (plan.roll) {
    const { at, duration } = plan.roll
    for (const id of plan.rolled) {
      const card = cards.get(id)!
      const [a, b] = [old.get(id)!.total, now.get(id)!.total]
      const total = card.from!.parts.total
      const [said, next] = [formatScore(a), formatScore(b)]
      const length = total ? (total.text.w / said.length) * next.length : 0
      const squeeze = total && length > total.box.w ? total.box.w / length : 1
      squeezes.set(id, squeeze)
      for (const column of each(card, (view) => view.from)) {
        const element = partOf(column, 'total')!
        if (squeeze < 1) {
          element.style.transformOrigin = '0% 100%'
          drive(at, duration, 'salip-step', (way) => {
            element.style.transform = `scaleX(${1 + (squeeze - 1) * way})`
          })
        }
        const strips = rollFigures(element, said, next, b > a)
        const apart = Math.min(0.04, 0.2 / Math.max(1, strips.length - 1))
        for (const { strip, order } of strips) {
          const rolls = duration - apart * (strips.length - 1)
          drive(at + apart * order, rolls, 'salip-step', (way) => {
            strip.style.transform = `translate3d(0,${(b > a ? -100 : 100) * way}%,0)`
          })
        }
      }
    }
  }

  const climbs = new Map(plan.climbers.map(({ id, delay }, i) => [id, { delay, place: i }]))
  if (plan.pass) {
    const { at, duration } = plan.pass
    for (const card of cards.values()) {
      const [, middle] = card.stops
      const climb = climbs.get(card.id)
      if (climb) {
        const start = at + climb.delay
        for (const { outer, frame } of card.views) {
          // The longest climb passes above the others.
          outer.style.zIndex = String(10 + climbs.size - climb.place)
          for (const half of frame) {
            turnAt(start, () => show(half, true))
            turnAt(start + travel, () => show(half, false))
          }
        }
        timeline
          .to(card.lift, { y: LIFT, duration: quick, ease: 'salip-quick' }, start)
          .to(
            card.pos,
            { ...middle, duration: travel - 2 * EDGE, ease: 'salip-travel' },
            start + EDGE,
          )
          .to(card.lift, { y: 0, duration: quick, ease: 'salip-quick' }, start + travel - quick)
      } else if (plan.climbers.length) {
        timeline.to(
          card.pos,
          { ...middle, duration: duration - 2 * EDGE, ease: 'salip-travel' },
          at + EDGE,
        )
      } else {
        timeline.to(card.pos, { ...middle, duration, ease: 'salip-step' }, at)
      }
    }
  }

  // What is drawn anew takes its new size with the widths that change. On a phone the letters do it
  // in one step, once the columns are wide enough for the leader's.
  const shaping = setChanged ? plan.pass : plan.take
  const change = shaping && shaping.at + (compact ? shaping.duration * BEATS.under : 0)
  for (const card of cards.values()) {
    const { from: a, to: b, id } = card
    const [, middle, end] = card.stops
    if (plan.take) {
      timeline.to(
        card.shift,
        {
          x: end.x - middle.x,
          w: end.w - middle.w,
          duration: plan.take.duration,
          ease: 'salip-travel',
        },
        plan.take.at,
      )
    }
    // The old leader keeps its colour until the block leaves it.
    const loses = leads(old.get(id)) && !leads(now.get(id))
    const turn = loses && plan.take ? Math.max(change ?? 0, plan.take.at) : change
    for (const { from: column, to: next } of card.views) {
      if (next && gains(id)) next.dataset.waiting = ''
      // One that only the picture after has shows from the start.
      if (!next || !column) continue
      show(next, false)
      if (turn !== null) {
        turnAt(turn, () => {
          show(column, false)
          show(next, true)
        })
      }
    }
    if (a && b && shaping) {
      if (!compact) {
        card.reshapes = PARTS.flatMap((part) => {
          const found = reshape(part, a, b, part === 'total' ? squeezes.get(id) : 1)
          return found ? [[part, found] as [string, Reshape]] : []
        })
        for (const [part, { origin }] of card.reshapes) {
          for (const next of each(card, (view) => view.to)) {
            const element = partOf(next, part as (typeof PARTS)[number])
            if (element) element.style.transformOrigin = origin
          }
        }
        timeline.to(
          card.shape,
          { k: 1, duration: shaping.duration, ease: 'salip-travel' },
          shaping.at,
        )
      }
    }

    // A rank rolls as its column sets down, in every drawing of it.
    if (plan.ranked.includes(id)) {
      const landed = plan.pass ? plan.pass.at + plan.pass.duration - step : (plan.roll?.at ?? 0)
      const [before_, after_] = [old.get(id)!.rank, now.get(id)!.rank]
      const up = (after_ ?? 0) > (before_ ?? 0)
      const drawings = card.views.flatMap((view) => [view.from, view.to])
      for (const column of drawings) {
        const element = column && partOf(column, 'rank')
        if (!element) continue
        for (const { strip } of rollFigures(element, figure(before_), figure(after_), up)) {
          drive(Math.max(0, landed), step, 'salip-step', (way) => {
            strip.style.transform = `translate3d(0,${(up ? -100 : 100) * way}%,0)`
          })
        }
      }
    }

    // A new name rolls in letter by letter.
    if (plan.renamed.includes(id) && plan.take) {
      for (const next of each(card, (view) => view.to)) {
        const name = partOf(next, 'name')!.querySelector<HTMLElement>('[data-name]')!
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
          drive(plan.take!.at + i * BEATS.letters, step, 'salip-step', (way) => {
            letter.style.transform = `translate3d(${-100 * (1 - way)}%,0,0)`
          })
        })
      }
    }
  }

  for (const { lens, at, way } of lenses) {
    show(lens.outer, false)
    turnAt(at, () => show(lens.outer, true))
    timeline.to(way, { k: 1, duration: plan.take!.duration, ease: 'salip-travel' }, at)
  }

  render()
  board.dataset.staged = ''
  return () => {
    timeline.kill()
    stage.remove()
    delete board.dataset.staged
  }
}

/**
 * The way from `from`, which the Scoreboard draws as a picture over itself, to `to`, which it draws
 * as it is. It starts once both have been fitted, and after `hold` seconds.
 */
export function SettleMotion({
  board,
  from,
  to,
  hold,
  onDone,
}: {
  board: RefObject<HTMLElement | null>
  from: Snapshot
  to: Snapshot
  hold: number
  onDone: () => void
}) {
  const done = useRef(onDone)
  useLayoutEffect(() => void (done.current = onDone))

  useGSAP(() => {
    let remove: (() => void) | null = null
    const wait = gsap.delayedCall(hold, () => {
      remove = playSettle(board.current!, from, to, () => done.current())
    })
    return () => {
      wait.kill()
      remove?.()
    }
  })

  return null
}
