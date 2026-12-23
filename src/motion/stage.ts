// The stage of a settle: the blocks of the two pictures drawn again as panes, with the lines of the
// players on them. The pictures themselves are read and never styled, so that what is left when the
// stage is taken away is the plain layout.
import { rollCells } from './text'

export const PARTS = ['rank', 'name', 'total'] as const
export type PartName = (typeof PARTS)[number]

const SELECT: Record<PartName, string> = {
  rank: '.line > .line-rank',
  name: '.line-name',
  total: '.line-total',
}

/** Where a part lies along its line, and what it says. */
export type Part = { left: number; width: number; said: string }

/** A block as one picture draws it. */
export type Drawn = {
  li: HTMLElement
  /** The block against the stage. */
  x: number
  w: number
  /** What the screen's corner takes at its left, and what is left for the line. */
  inset: number
  width: number
  ground: string
  /** The size of the name, on which the whole line hangs. */
  size: number
  parts: Partial<Record<PartName, Part>>
}

export const partOf = (holder: Element, part: PartName) =>
  holder.querySelector<HTMLElement>(SELECT[part])

/** The first text in a part, which is what it says: a rank also holds words for a screen reader. */
const textOf = (part: HTMLElement) => {
  const holder = part.querySelector<HTMLElement>(':scope > [data-name], :scope > [data-total]') ?? part
  return [...holder.childNodes].find((node) => node.nodeType === Node.TEXT_NODE)?.textContent ?? ''
}

/** The blocks of a picture by player, against `origin`. */
export function measure(list: HTMLElement, origin: DOMRect): Map<string, Drawn> {
  return new Map(
    [...list.querySelectorAll<HTMLElement>(':scope > [data-block]')].map((li) => {
      const rect = li.getBoundingClientRect()
      const style = getComputedStyle(li)
      const [left, right] = [style.paddingLeft, style.paddingRight].map((v) => parseFloat(v) || 0)
      const line = li.querySelector<HTMLElement>('.line')!
      const parts: Drawn['parts'] = {}
      for (const name of PARTS) {
        const part = partOf(li, name)
        if (part) parts[name] = { left: part.offsetLeft, width: part.offsetWidth, said: textOf(part) }
      }
      const drawn: Drawn = {
        li,
        x: rect.left - origin.left,
        w: rect.width,
        inset: li.clientLeft + left,
        width: li.clientWidth - left - right,
        ground: li.dataset.ground!,
        size: parseFloat(getComputedStyle(line).fontSize),
        parts,
      }
      return [li.dataset.block!, drawn]
    }),
  )
}

/** Whether the line of a player is drawn at another size or width in the two pictures. */
export const differs = (a: Drawn, b: Drawn) =>
  Math.abs(a.size - b.size) > 0.5 ||
  PARTS.some((name) => {
    const [was, is] = [a.parts[name], b.parts[name]]
    return !!was && !!is && was.said === is.said && Math.abs(was.width - is.width) > 1
  })

/** Where the baseline of a line lies in the box of each of its parts, and beside the middle. */
const BASELINE = 0.835
const BESIDE = 0.3

/** How a part is moved and scaled to look as it did before. */
export type Shape = { dx: number; dy: number; sx: number; sy: number }

/** A rank and a name stand on their start, a total on its end. */
export const originOf = (part: PartName) =>
  `${part === 'total' ? 100 : 0}% ${BASELINE * 100}%`

export function shapeOf(part: PartName, from: Drawn, to: Drawn): Shape | null {
  const [was, is] = [from.parts[part], to.parts[part]]
  if (!was || !is || !from.size || !to.size) return null
  const size = from.size / to.size
  // The same words are matched end to end; others by the size of their letters.
  const along = was.said === is.said && is.width ? was.width / is.width : size
  return {
    dx: part === 'total' ? was.left + was.width - (is.left + is.width) : was.left - is.left,
    dy: BESIDE * (from.size - to.size),
    sx: part === 'rank' ? size : along,
    sy: size,
  }
}

const box = (name: string, parent: Element) => {
  const element = parent.appendChild(document.createElement('div'))
  element.className = name
  return element
}

/** One ground a pane shows, and the copies of lines drawn on it. */
export type Layer = HTMLElement

export type Pane = {
  /** The widest the pane is at any time, which its boxes are made for. */
  max: number
  outer: HTMLElement
  inner: HTMLElement
  /** Its ground before, and, where that changes, the one that fills over it from the foot. */
  layers: Layer[]
  fill: HTMLElement | null
  edges: HTMLElement[]
}

type Ground = { ground: string; divided?: boolean }

export function drawPane(parent: Element, max: number, before: Ground, after?: Ground): Pane {
  const outer = box('stage-pane', parent)
  outer.style.width = `${max}px`
  const inner = box('stage-inner', outer)
  const layer = (within: Element, { ground, divided }: Ground) => {
    const made = box('stage-layer', within)
    made.dataset.ground = ground
    if (divided) made.dataset.divided = ''
    return made
  }
  const layers = [layer(inner, before)]
  let fill: HTMLElement | null = null
  if (after && (after.ground !== before.ground || after.divided !== before.divided)) {
    fill = box('stage-fill', inner)
    layers.push(layer(fill, after))
  }
  const edges = layers.map((within) => box('stage-edge', within))
  return { max, outer, inner, layers, fill, edges }
}

/**
 * A pane shows `x` to `x + w` of the stage: the outer box clips on the right and the inner one is
 * moved back, so that a change of width costs no layout. `scale` widens it, with all that is on it.
 */
export function placePane({ max, outer, inner }: Pane, x: number, w: number, scale = 1) {
  outer.style.transform = `translate3d(${x + w - max}px,0,0)${scale === 1 ? '' : ` scaleX(${scale})`}`
  inner.style.transform = `translate3d(${max - w}px,0,0)`
  outer.style.visibility = w < 0.5 ? 'hidden' : ''
}

/** Shows the coming ground from the foot up to `way` of the height: two moves that cancel out. */
export function fillPane({ fill, layers }: Pane, way: number) {
  if (!fill) return
  const rest = (1 - way) * 100
  fill.style.transform = `translate3d(0,${rest}%,0)`
  layers[1].style.transform = `translate3d(0,${-rest}%,0)`
}

/** The line of a player, drawn again on a layer: what its picture holds, without its ground. */
export function drawLine({ li, width }: Drawn, layer: Layer): HTMLElement {
  const holder = li.cloneNode(true) as HTMLElement
  for (const name of ['data-block', 'data-lead', 'data-ground']) holder.removeAttribute(name)
  Object.assign(holder.style, { width: `${width}px`, margin: '0', padding: '0', border: '0' })
  // Under the edge of its pane.
  layer.insertBefore(holder, layer.lastElementChild)
  return holder
}

/**
 * A part's text as figures that roll from `before` to `after`, set from the side given. Returns the
 * strips to move.
 */
export function rollFigures(
  element: HTMLElement,
  before: string,
  after: string,
  up: boolean,
  set: 'start' | 'end' = 'start',
) {
  const node = [...element.childNodes].find((child) => child.nodeType === Node.TEXT_NODE)
  const figures = document.createDocumentFragment()
  const strips: { strip: HTMLElement; order: number }[] = []
  // The figures that leave for no other take no room while they go, so that the text is as wide as
  // the one it comes to and the name beside it keeps its letters. They are counted from the side
  // where the figures are set, so they stand together at the other one.
  let leaving: HTMLElement | null = null
  for (const { from, to, order } of rollCells(before, after, set)) {
    // A text that goes altogether keeps its room to the end.
    const leaves = to === '' && after !== ''
    if (leaves && !leaving) {
      leaving = figures.appendChild(document.createElement('span'))
      leaving.className = 'roll-leaving'
      if (set === 'end') leaving.dataset.ahead = ''
    }
    const cell = (leaves ? leaving! : figures).appendChild(document.createElement('span'))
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
