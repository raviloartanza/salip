// The stage of a settle: the columns of the two pictures drawn again as cards that move, and the
// blocks of the accent. The pictures themselves are read and never styled, so that what is left when
// the stage is taken away is the plain layout.
import { rollCells } from './text'

type Rect = { x: number; y: number; w: number; h: number }
/** The box of an element against its column, and the box of the text in it. */
type Measure = { box: Rect; text: Rect; font: number; said: string }

export const PARTS = ['rank', 'name', 'total'] as const
export type Part = (typeof PARTS)[number]

const SELECT: Record<Part, string> = {
  rank: ':scope > [data-rank]',
  name: ':scope > .column-name:not(.column-over)',
  total: ':scope > [data-total]',
}

/** A column as one picture draws it. */
export type Column = {
  li: HTMLElement
  x: number
  w: number
  /** The first of its picture has no rule on its left. */
  first: boolean
  cap: string
  parts: Partial<Record<Part, Measure>>
}

const against = (rect: DOMRect, column: DOMRect): Rect => ({
  x: rect.left - column.left,
  y: rect.top - column.top,
  w: rect.width,
  h: rect.height,
})

function measurePart(column: DOMRect, element: HTMLElement): Measure | undefined {
  const holder = element.querySelector<HTMLElement>(':scope > [data-name]') ?? element
  const text = [...holder.childNodes].find((node) => node.nodeType === Node.TEXT_NODE)
  if (!text) return
  const range = document.createRange()
  range.selectNodeContents(text)
  return {
    box: against(element.getBoundingClientRect(), column),
    text: against(range.getBoundingClientRect(), column),
    font: parseFloat(getComputedStyle(holder).fontSize),
    said: text.textContent!,
  }
}

/** The columns of a picture by player, against `origin`. */
export function measure(list: HTMLElement, origin: DOMRect): Map<string, Column> {
  const cap = list.style.getPropertyValue('--cap')
  return new Map(
    [...list.querySelectorAll<HTMLElement>(':scope > [data-column]')].map((li, i) => {
      const rect = li.getBoundingClientRect()
      const parts: Column['parts'] = {}
      for (const part of PARTS) {
        const element = li.querySelector<HTMLElement>(SELECT[part])
        const found = element && measurePart(rect, element)
        if (found) parts[part] = found
      }
      const column = { li, x: rect.left - origin.left, w: rect.width, first: i === 0, cap, parts }
      return [li.dataset.column!, column]
    }),
  )
}

const box = (name: string, parent: HTMLElement) => {
  const element = parent.appendChild(document.createElement('div'))
  element.className = name
  return element
}

/** A column drawn again. Its rule always shows, outside the card where the picture has none. */
function redraw(column: Column, parent: HTMLElement): HTMLElement {
  const li = column.li.cloneNode(true) as HTMLElement
  delete li.dataset.column
  li.style.setProperty('--cap', column.cap)
  li.style.left = `${column.first ? -2 : 0}px`
  li.style.width = `${column.w + (column.first ? 2 : 0)}px`
  return parent.appendChild(li)
}

export const partOf = (li: HTMLElement, part: Part) => li.querySelector<HTMLElement>(SELECT[part])

/** One drawing of a card: the two clips, and in them the column before and after. */
export type View = {
  outer: HTMLElement
  inner: HTMLElement
  /** The outline of a column that has left the row, in two halves that follow its width. */
  frame: HTMLElement[]
  from: HTMLElement | null
  to: HTMLElement | null
}

export type Card = {
  id: string
  /** The widest this card is at any time, which its clips are made for. */
  max: number
  from: Column | undefined
  to: Column | undefined
  views: View[]
}

/**
 * A card shows `x` to `x + w` of the stage: the outer box clips on the right and the inner one is
 * moved back, so that a change of width costs no layout.
 */
export function drawCard(card: Card, parent: HTMLElement): View {
  const outer = box('stage-card', parent)
  outer.style.width = `${card.max}px`
  const inner = box('stage-inner', outer)
  inner.style.width = `${card.max}px`
  const from = card.from ? redraw(card.from, inner) : null
  const to = card.to ? redraw(card.to, inner) : null
  // Its left and its foot move with the left edge of the card, its right with the right one.
  const frame = [box('stage-frame', inner), box('stage-frame-end', outer)]
  const view = { outer, inner, frame, from, to }
  card.views.push(view)
  return view
}

export function placeCard(card: Card, x: number, w: number, lift: number) {
  for (const { outer, inner } of card.views) {
    outer.style.transform = `translate3d(${x + w - card.max}px,${-lift}px,0)`
    inner.style.transform = `translate3d(${card.max - w}px,0,0)`
    outer.style.visibility = w < 0.5 ? 'hidden' : ''
  }
}

/** A block of the accent, with the cards it passes over drawn again in black on it. */
export type Lens = {
  max: number
  outer: HTMLElement
  inner: HTMLElement
  world: HTMLElement
}

export function drawLens(max: number, parent: HTMLElement, width: number): Lens {
  const outer = box('stage-lens', parent)
  outer.style.width = `${max}px`
  const inner = box('stage-inner', outer)
  inner.style.width = `${max}px`
  const world = box('stage-world', inner)
  // Given, not read: reading it here would lay the page out in the middle of the drawing.
  world.style.width = `${width}px`
  return { max, outer, inner, world }
}

/** The three moves cancel out, so that what is on the block stays where it is. */
export function placeLens({ max, outer, inner, world }: Lens, x: number, w: number) {
  outer.style.transform = `translate3d(${x + w - max}px,0,0)`
  inner.style.transform = `translate3d(${max - w}px,0,0)`
  world.style.transform = `translate3d(${-x}px,0,0)`
}

/**
 * How a part of the column after is drawn to look like the one before: moved so that its anchor is
 * where the old one was, and scaled to its size. A name stands on its lower end, a total on its
 * baseline, a rank hangs from the top. `squeeze` is how far the old total was narrowed for figures
 * that are longer than its own.
 */
export type Reshape = {
  origin: string
  dx: number
  dy: number
  sx: number
  sy: number
}

export function reshape(part: Part, from: Column, to: Column, squeeze = 1): Reshape | null {
  const was = from.parts[part]
  const is = to.parts[part]
  if (!was || !is) return null
  const low = part !== 'rank'
  const anchor = ({ text }: Measure) => ({ x: text.x, y: low ? text.y + text.h : text.y })
  const a = anchor(was)
  const b = anchor(is)
  const font = was.font / is.font
  // The same words are matched box to box; others by the size of their letters.
  const same = was.said === is.said
  const sx = part === 'name' || !same ? font : (was.text.w / is.text.w) * squeeze
  const sy = part === 'name' && same ? was.text.h / is.text.h : font
  return {
    origin: `${b.x - is.box.x}px ${b.y - is.box.y}px`,
    dx: a.x - b.x,
    dy: a.y - b.y,
    sx: part === 'total' && !same ? font * squeeze : sx,
    sy,
  }
}

/** Whether a part is drawn at another size in the two pictures. */
export const differs = (a: Measure, b: Measure) =>
  Math.abs(a.font - b.font) > 0.5 ||
  Math.abs(a.text.w - b.text.w) > 1 ||
  Math.abs(a.text.h - b.text.h) > 1

/** A part's text as figures that roll from `before` to `after`. Returns the strips to move. */
export function rollFigures(element: HTMLElement, before: string, after: string, up: boolean) {
  const node = [...element.childNodes].find((child) => child.nodeType === Node.TEXT_NODE)
  const figures = document.createDocumentFragment()
  const strips: { strip: HTMLElement; order: number }[] = []
  for (const { from, to, order } of rollCells(before, after)) {
    const cell = figures.appendChild(document.createElement('span'))
    cell.className = 'roll-cell'
    const strip = cell.appendChild(document.createElement('span'))
    strip.className = 'roll-strip'
    const old = strip.appendChild(document.createElement('span'))
    // A place without a figure holds a space of no width, so that its line keeps its height.
    old.dataset.ch = from || '\u200b'
    if (order === null) continue
    // Up: the new figure comes from below as the old one leaves at the top.
    const next = strip.appendChild(document.createElement('span'))
    next.dataset.ch = to || '\u200b'
    next.className = up ? 'roll-below' : 'roll-above'
    strips.push({ strip, order })
  }
  if (node) node.replaceWith(figures)
  else element.prepend(figures)
  return strips
}
