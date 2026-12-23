'use client'

// Champion's poster (DESIGN.md, Effects): the way from the blocks as they stood to the last
// picture, which lies underneath from the start. Everything moves level or upright, and only by
// transforms and clips, which lay nothing out again. The times are in finale-plan.ts.
import { type RefObject, useLayoutEffect, useRef } from 'react'
import type { Snapshot } from '@/match/model'
import { planFinale } from './finale-plan'
import { gsap, motionTokens, useGSAP } from './setup'
import { rollFigures } from './stage'
import { graphemes } from './text'

/** A phone held upright, where the rows run up the screen as the lines on the blocks do. */
const UPRIGHT = '(orientation: portrait) and (width < 48rem)'
/** How high a row is, about, and how many there may be. */
const ROW = 120
const ROWS = [5, 9] as const
/** The widths of the typeface, one after another down the rows. */
const WIDTHS = [62, 125, 87, 112, 75, 100, 69, 119, 94]
/**
 * How fast a row slides, in heights of a row a second: slow enough that no spot is passed by more
 * than two letters in a second, which would be a flash.
 */
const SPEED = 0.4
/** Between the figures of a total that rolls in. */
const FIGURE = 0.03

const element = (className: string, parent: Element) => {
  const made = parent.appendChild(document.createElement('div'))
  made.className = className
  return made
}

/** The rows of the champions' names, which take turns: each with what moves it. */
function drawRows(board: HTMLElement, names: string[], upright: boolean) {
  const layer = element('finale', board)
  layer.setAttribute('aria-hidden', 'true')
  layer.inert = true
  const along = upright ? board.clientHeight : board.clientWidth
  const across = upright ? board.clientWidth : board.clientHeight
  const count = Math.max(
    names.length,
    Math.min(ROWS[1], Math.max(ROWS[0], Math.round(across / ROW))),
  )
  const size = across / count
  layer.style.setProperty('--row', `${size}px`)
  if (upright) layer.dataset.upright = ''
  const rows = Array.from({ length: count }, (_, i) => {
    const row = element('finale-row', layer)
    row.style.setProperty('--t', String(count > 1 ? i / (count - 1) : 0))
    row.style[upright ? 'left' : 'top'] = `${i * size}px`
    const line = element('finale-line', row)
    const name = names[i % names.length]
    // Enough of them to be longer than the screen and the way they slide: no letter is narrower
    // than a third of its size.
    const times = Math.ceil((1.5 * along) / (size * (graphemes(name).length / 3 + 1))) + 1
    const text = line.appendChild(document.createElement('span'))
    text.textContent = Array.from({ length: times }, () => name).join('\u2003')
    line.style.fontStretch = `${WIDTHS[i % WIDTHS.length]}%`
    return { row, line, champion: i % names.length, at: i * size }
  })
  return { layer, rows, size }
}

/** Plays the finale on `board`. Returns what takes it all away again. */
function playFinale(board: HTMLElement, snapshot: Snapshot, done: () => void): () => void {
  const blocks = board.querySelector<HTMLElement>(':scope > .before > .blocks')
  const champions = [...board.querySelectorAll<HTMLElement>(':scope > .champions > li')]
  const standings = [...board.querySelectorAll<HTMLElement>(':scope > .final > li')]
  // Zoomed in past what fits, the blocks scroll, and nothing is played over them.
  if (!blocks || !champions.length || blocks.scrollWidth > blocks.clientWidth + 1) {
    done()
    return () => {}
  }

  const tokens = motionTokens()
  const plan = planFinale(snapshot.standings.length, champions.length, tokens)
  const upright = window.matchMedia(UPRIGHT).matches
  const [along, across] = upright ? (['y', 'x'] as const) : (['x', 'y'] as const)
  const cards = [...blocks.children] as HTMLElement[]
  const first = cards.slice(0, champions.length)
  for (const card of first) card.dataset.champion = ''
  const block = element('finale-block', blocks.parentElement!)
  const names = snapshot.standings.filter((row) => row.rank === 1).map((row) => row.name)
  const { layer, rows, size } = drawRows(board, names, upright)
  const made: HTMLElement[] = [block, layer]

  const timeline = gsap.timeline({ onComplete: done })

  for (const { place, at, duration } of plan.drops) {
    timeline.to(cards[place], { y: board.clientHeight, duration, ease: 'salip-travel' }, at)
  }

  // From as wide as the champions' blocks are, which lie at the left.
  const wide = first.reduce((sum, card) => sum + card.offsetWidth, 0) / board.clientWidth
  timeline.set(block, { visibility: 'visible' }, plan.sweep.at)
  timeline.fromTo(
    block,
    { scaleX: wide },
    { scaleX: 1, duration: plan.sweep.duration, ease: 'salip-travel' },
    plan.sweep.at,
  )

  const slideEnd = plan.merge.at + plan.merge.duration
  rows.forEach(({ row, line }, i) => {
    const at = plan.rows.at + i * plan.rows.apart
    // Each slides against its neighbours, and comes in from the side it slides from.
    const way = i % 2 ? 1 : -1
    const slide = size * SPEED * (slideEnd - at)
    // Opened from that side, its letters in their places: run in whole, they would flicker.
    const closed = upright
      ? way > 0 ? 'inset(0% 0% 100% 0%)' : 'inset(100% 0% 0% 0%)'
      : way > 0 ? 'inset(0% 100% 0% 0%)' : 'inset(0% 0% 0% 100%)'
    timeline.fromTo(
      row,
      { clipPath: closed },
      { clipPath: 'inset(0% 0% 0% 0%)', duration: tokens.step, ease: 'salip-step' },
      at,
    )
    timeline.fromTo(
      line,
      { [along]: way > 0 ? -slide : 0 },
      { [along]: way > 0 ? 0 : -slide, duration: slideEnd - at, ease: 'none' },
      at,
    )
  })

  // The rows run together, those of each champion where that name will stand. What they uncover is
  // the accent alone, not the blocks that lay under them.
  timeline.set(first, { visibility: 'hidden' }, plan.merge.at)
  const origin = board.getBoundingClientRect()
  const centre = (box: DOMRect) =>
    upright ? box.left + box.width / 2 - origin.left : box.top + box.height / 2 - origin.top
  const boxes = champions.map((band) =>
    band.querySelector<HTMLElement>('[data-name]')!.getBoundingClientRect(),
  )
  for (const { row, champion, at } of rows) {
    const to = centre(boxes[champion]) - size / 2
    // The one with the least way to go ends on top.
    row.style.zIndex = String(Math.round(board.clientWidth + board.clientHeight - Math.abs(to - at)))
    timeline.to(
      row,
      { [across]: to - at, duration: plan.merge.duration, ease: 'salip-step' },
      plan.merge.at,
    )
  }

  // The one name grows out of them, and the rows and the blocks are done with.
  // The block is named too: shown by itself, it would not go with what holds it.
  timeline.set([layer, blocks.parentElement, block], { visibility: 'hidden' }, plan.name.at)
  champions.forEach((band, i) => {
    const name = band.querySelector<HTMLElement>('.champion-name')!
    const thick = upright ? boxes[i].width : boxes[i].height
    timeline.fromTo(
      name,
      { [upright ? 'scaleX' : 'scaleY']: Math.min(1, size / thick) },
      {
        [upright ? 'scaleX' : 'scaleY']: 1,
        duration: plan.name.duration,
        ease: 'salip-step',
        immediateRender: false,
      },
      plan.name.at,
    )
  })

  // The total rolls up beside it. It rolls on a copy: the figures on the page stay as they are.
  for (const band of champions) {
    const total = band.querySelector<HTMLElement>('[data-total]')!
    const copy = total.cloneNode(true) as HTMLElement
    delete copy.dataset.total
    copy.setAttribute('aria-hidden', 'true')
    copy.classList.add('champion-rolling')
    Object.assign(copy.style, { left: `${total.offsetLeft}px`, top: `${total.offsetTop}px` })
    band.append(copy)
    made.push(copy)
    const strips = rollFigures(copy, '', total.textContent!, true)
    gsap.set(total, { opacity: 0 })
    for (const { strip, order } of strips) {
      timeline.to(
        strip,
        { yPercent: -100, duration: plan.total.duration - 6 * FIGURE, ease: 'salip-travel' },
        plan.total.at + order * FIGURE,
      )
    }
  }

  // The standings step in from below, rank 1 first, each in its own place: run in from the edge of
  // the screen, their lines would pass one another's and flicker.
  standings.forEach((row, i) => {
    timeline.fromTo(
      row,
      { y: row.offsetHeight, clipPath: 'inset(0% 0% 100% 0%)' },
      { y: 0, clipPath: 'inset(0% 0% 0% 0%)', duration: plan.standings.duration, ease: 'salip-step' },
      plan.standings.at + i * plan.standings.apart,
    )
  })
  timeline.set({}, {}, plan.end)

  return () => {
    for (const each of made) each.remove()
    for (const card of first) delete card.dataset.champion
  }
}

/**
 * Any key or tap goes to the last picture, and does nothing else: the press is taken before anyone
 * else has it, and so is what a browser makes of it afterwards.
 */
function skipOnPress(skip: () => void): () => void {
  const swallow = (event: Event) => {
    event.preventDefault()
    event.stopPropagation()
  }
  /** Takes the next `made`, if it comes before the press is long over. */
  const also = (made: 'click' | 'keyup', release: 'pointerup' | 'keyup') => {
    const off = () => window.removeEventListener(made, take, true)
    const take = (event: Event) => {
      swallow(event)
      off()
    }
    window.addEventListener(made, take, true)
    window.addEventListener(release, () => setTimeout(off, 400), { capture: true, once: true })
  }
  const onPointer = (event: PointerEvent) => {
    swallow(event)
    also('click', 'pointerup')
    skip()
  }
  const onKey = (event: KeyboardEvent) => {
    if (event.repeat) return
    // A shortcut of the browser's stays one.
    if (!event.ctrlKey && !event.metaKey && !event.altKey) {
      swallow(event)
      also('keyup', 'keyup')
    }
    skip()
  }
  window.addEventListener('pointerdown', onPointer, true)
  window.addEventListener('keydown', onKey, true)
  return () => {
    window.removeEventListener('pointerdown', onPointer, true)
    window.removeEventListener('keydown', onKey, true)
  }
}

/** Plays the finale of `snapshot` on `board`, once it is not `held`. */
export function FinaleMotion({
  board,
  snapshot,
  held,
  onDone,
}: {
  board: RefObject<HTMLElement | null>
  snapshot: Snapshot
  held: boolean
  onDone: () => void
}) {
  const done = useRef(onDone)
  useLayoutEffect(() => void (done.current = onDone))

  useGSAP(
    () => {
      if (held) return
      const finish = () => done.current()
      const takeDown = playFinale(board.current!, snapshot, finish)
      const stopListening = skipOnPress(finish)
      return () => {
        stopListening()
        takeDown()
      }
    },
    { dependencies: [held], revertOnUpdate: true },
  )

  return null
}
