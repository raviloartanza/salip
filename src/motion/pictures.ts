// The two ends of a change of window, read off the screen: every player's line as it stands on the
// Scoreboard and as it lies on the board. Nothing here writes to either.
import type { Box, Point } from './morph-plan'
import { rowOf } from './row-copy'

export const PARTS = ['rank', 'name', 'total'] as const
export type Part = (typeof PARTS)[number]

/** One part of a line, as it is drawn. */
export type Words = {
  text: string
  /** Its middle. */
  center: Point
  /** How long it is along its line; null until its copy has been measured, as a row's name is. */
  length: number | null
  /** The room a name has before it is cut. */
  room?: number
  /** Where a row's name starts, in its field. */
  x?: number
  size: number
  weight: string
  stretch: string
  spacing: string
  color: string
}

export type Ground = 'field' | 'ink' | 'accent' | 'none'

export type Side = {
  box: Box
  /** Its line runs up the screen. */
  standing: boolean
  ground: Ground
  /** Parted from the joint leader before it by a line. */
  divided: boolean
  /** Out of the board's view: it has no thickness there. */
  gone?: boolean
  parts: Partial<Record<Part, Words>>
}

/** What opens and shuts on the board beside the lines: a cell, and its place in the queue. */
export type Flip = {
  element: HTMLElement
  row: number | 'head' | 'add'
  column: number
}

export type Standings = {
  /** By player, the leader first. */
  sides: Map<string, Side>
  /** The accent that fills the screen of an ended match. */
  backdrop: Box | null
  /** What is drawn on it beside the players' lines, placed against it. */
  onIt?: HTMLElement
}

export type Board = {
  sides: Map<string, Side>
  /** What is drawn of the board beside the players' lines. */
  rest: HTMLElement
  flips: Flip[]
  /** The part of the board in view, where a row reaches out of it. */
  clip: Box | null
}

/** A rect of the screen against `origin`, which the stage covers. */
const boxFrom = (rect: DOMRect, origin: DOMRect): Box => ({
  x: rect.left - origin.left,
  y: rect.top - origin.top,
  w: rect.width,
  h: rect.height,
})

const middleOf = ({ x, y, w, h }: Box): Point => ({
  x: x + w / 2,
  y: y + h / 2,
})

const textOf = (element: Element) =>
  [...element.childNodes].find((node) => node.nodeType === Node.TEXT_NODE)

/** What an element reads: also where the stylesheet draws it, figure by figure. */
const textIn = (element: Element) =>
  element.textContent ||
  [...element.querySelectorAll('[data-ch]')].map((each) => each.getAttribute('data-ch')).join('')

/** The box of what a text takes, which its element may be larger than. */
function boxOfText(element: Element, origin: DOMRect): Box {
  const node = textOf(element)
  const range = document.createRange()
  if (node) range.selectNodeContents(node)
  return boxFrom(
    (node && range.getBoundingClientRect?.()) || element.getBoundingClientRect(),
    origin,
  )
}

/** A part as `element` draws it, in `box`, standing or lying. */
function wordsIn(element: Element, box: Box, standing: boolean, text?: string): Words {
  const style = getComputedStyle(element)
  return {
    text: text ?? textIn(element),
    center: middleOf(box),
    length: standing ? box.h : box.w,
    size: parseFloat(style.fontSize),
    weight: style.fontWeight,
    stretch: style.fontStretch,
    spacing: style.wordSpacing,
    // A figure that is falling is not drawn in the meantime, by what it is read by.
    color: getComputedStyle(element.closest('.flap') ?? element).color,
  }
}

/** The box of the text where it is shorter than the cell that holds it, and else the cell's. */
function boxOfWords(element: Element, origin: DOMRect): Box {
  const [cell, text] = [
    boxFrom(element.getBoundingClientRect(), origin),
    boxOfText(element, origin),
  ]
  return text.w < cell.w ? { ...cell, x: text.x, w: text.w } : cell
}

/** A line's parts: each found by its selector, and measured by its text or by its box. */
function partsOf(
  holder: Element,
  origin: DOMRect,
  standing: boolean,
  select: Partial<Record<Part, string>>,
  /** Its cells are wider than what they say. */
  spread = false,
): Side['parts'] {
  const parts: Side['parts'] = {}
  for (const part of PARTS) {
    const element = select[part] ? holder.querySelector(select[part]) : null
    if (!element) continue
    const box =
      part === 'rank'
        ? boxOfText(element, origin)
        : spread
          ? boxOfWords(element, origin)
          : boxFrom(element.getBoundingClientRect(), origin)
    // A leader's rank says so beside it, for a reader of the screen only.
    const text = part === 'rank' ? textOf(element)?.textContent : undefined
    parts[part] = wordsIn(element, box, standing, text ?? undefined)
    // A name that is cut keeps its cut.
    if (part === 'name' && element.scrollWidth > element.clientWidth) {
      parts[part].room = standing ? box.h : box.w
    }
  }
  return parts
}

/** The blocks of a live match, or of the picture that lies over them until a settle or finale. */
function blockSides(list: HTMLElement, origin: DOMRect): Map<string, Side> {
  return new Map(
    [...list.querySelectorAll<HTMLElement>(':scope > [data-block]')].map((block) => {
      const before = block.previousElementSibling as HTMLElement | null
      const side: Side = {
        box: boxFrom(block.getBoundingClientRect(), origin),
        standing: true,
        ground: block.dataset.ground as Ground,
        divided: !!(block.dataset.lead && before?.dataset.lead),
        parts: partsOf(block, origin, true, {
          rank: '.line > .line-rank',
          name: '.line-name > [data-name]',
          total: '.line-total > [data-total]',
        }),
      }
      return [block.dataset.block!, side]
    }),
  )
}

/**
 * The last picture of an ended match: the champions' names in their bands, the others in their line
 * of the final standings, all on the accent that fills the screen.
 */
function finalSides(board: HTMLElement, origin: DOMRect): Map<string, Side> {
  const bands = new Map(
    [...board.querySelectorAll<HTMLElement>(':scope > .champions > li')].map((band) => [
      band.dataset.line!,
      band,
    ]),
  )
  return new Map<string, Side>(
    [...board.querySelectorAll<HTMLElement>(':scope > .final > li')].map((line) => {
      const id = line.dataset.line!
      const listed = partsOf(
        line,
        origin,
        false,
        { rank: '[data-rank]', name: '[data-name]', total: '[data-total]' },
        true,
      )
      const band = bands.get(id)
      if (!band) {
        const box = boxFrom(line.getBoundingClientRect(), origin)
        return [
          id,
          {
            box,
            standing: false,
            ground: 'none',
            divided: false,
            parts: listed,
          },
        ]
      }
      const name = band.querySelector<HTMLElement>('[data-name]')!
      // A phone held upright has the name run up the screen.
      const standing = getComputedStyle(name).writingMode.startsWith('vertical')
      const parts = partsOf(band, origin, standing, {
        total: '[data-total]',
      })
      const halves = [...name.children].map((half) => half.textContent)
      parts.name = wordsIn(
        name,
        boxFrom(name.getBoundingClientRect(), origin),
        standing,
        name.dataset.lines ? halves.join('\n') : name.textContent!,
      )
      const box = boxFrom(band.getBoundingClientRect(), origin)
      return [id, { box, standing, ground: 'accent', divided: false, parts }]
    }),
  )
}

/**
 * The champions' lines in the final standings, which stay on the accent: their lines go from the
 * bands, where their names are.
 */
function championsListed(board: HTMLElement, backdrop: Box): HTMLElement | undefined {
  const list = board.querySelector<HTMLElement>(':scope > .final')
  if (!list) return undefined
  const rect = boxFrom(list.getBoundingClientRect(), board.getBoundingClientRect())
  // As it is, with what the stylesheet knows it by.
  const copy = list.cloneNode(true) as HTMLElement
  const champions = board.querySelectorAll(':scope > .champions > li').length
  // They stand first.
  for (const line of [...copy.children].slice(champions)) {
    ;(line as HTMLElement).style.visibility = 'hidden'
  }
  Object.assign(copy.style, {
    position: 'absolute',
    left: `${rect.x - backdrop.x}px`,
    top: `${rect.y - backdrop.y}px`,
    width: `${rect.w}px`,
    height: `${rect.h}px`,
  })
  return copy
}

/** The Scoreboard as it is on the screen. */
export function standingsOf(windows: HTMLElement): Standings | null {
  const board = windows.querySelector<HTMLElement>('.board')
  if (!board) return null
  const origin = windows.getBoundingClientRect()
  const list =
    board.querySelector<HTMLElement>(':scope > .before > .blocks') ??
    board.querySelector<HTMLElement>(':scope > .blocks')
  if (list) return { sides: blockSides(list, origin), backdrop: null }
  const backdrop = boxFrom(board.getBoundingClientRect(), origin)
  return { sides: finalSides(board, origin), backdrop, onIt: championsListed(board, backdrop) }
}

/** Where a copy of a row's cells is put, and the cells that open and shut. */
function copyRow(
  scroller: HTMLElement,
  row: HTMLTableRowElement,
  top: number,
  cells: HTMLTableCellElement[],
) {
  const holder = document.createElement('div')
  holder.style.top = `${top}px`
  const table = rowOf(scroller, row, cells)
  // Sizes that a container decides are taken as they are: the copy stands outside it.
  const copies = [...table.rows[0].cells]
  cells.forEach((cell, i) => {
    copies[i].style.fontSize = getComputedStyle(cell).fontSize
    const field = cell.querySelector('input')
    if (field) copies[i].querySelector('input')!.style.fontSize = getComputedStyle(field).fontSize
  })
  holder.append(table)
  return { holder, copies }
}

/** The cells of a row that are in view: those that stay, and the rounds between them. */
function inView(row: HTMLTableRowElement): HTMLTableCellElement[] {
  const cells = [...row.cells]
  const stays = (part: string) =>
    row.querySelector(`[data-part="${part}"]`)!.getBoundingClientRect()
  const [left, right] = [stays('name').right, stays('total').left]
  return cells.filter((cell) => {
    if (cell.dataset.part !== 'score') return true
    const box = cell.getBoundingClientRect()
    const middle = box.left + box.width / 2
    return middle > left && middle < right
  })
}

/** The board as it lies on the Table, which must be laid out. */
export function boardOf(windows: HTMLElement): Board | null {
  const scroller = windows.querySelector<HTMLElement>('.board-scroll')
  if (!scroller) return null
  const origin = windows.getBoundingClientRect()
  const view = boxFrom(scroller.getBoundingClientRect(), origin)
  view.w = scroller.clientWidth
  view.h = scroller.clientHeight
  const sides = new Map<string, Side>()
  const flips: Flip[] = []
  let cut = false

  const rest = document.createElement('div')
  rest.className = 'board-area on-ink morph-rest'
  const holder = rest.appendChild(document.createElement('div'))
  holder.className = 'board-scroll'
  Object.assign(holder.style, {
    left: `${view.x}px`,
    top: `${view.y}px`,
    width: `${view.w}px`,
    height: `${view.h}px`,
  })

  const head = scroller.querySelector('thead')!
  const rows = [...scroller.querySelectorAll('tbody tr')] as HTMLTableRowElement[]
  const headRow = head.rows[0]
  // A phone's board says the round above it, and has no heads to open.
  if (headRow.offsetHeight > 0) {
    const cells = inView(headRow)
    const { holder: copy, copies } = copyRow(scroller, headRow, 0, cells)
    holder.append(copy)
    copies.forEach((element, column) => flips.push({ element, row: 'head', column }))
  }

  let place = 0
  for (const row of rows) {
    const box = boxFrom(row.getBoundingClientRect(), origin)
    const top = box.y - view.y
    const height = box.h
    box.x = view.x
    box.w = view.w
    const gone = box.y >= view.y + view.h - 1 || box.y + box.h <= view.y + 1
    const id = row.dataset.player
    if (id !== undefined) {
      if (!gone && box.y + box.h > view.y + view.h + 1) cut = true
      const leads = row.dataset.lead !== undefined
      const parts = partsOf(row, origin, false, {
        rank: 'td[data-part="rank"] .flap-said, td[data-part="rank"] [aria-hidden]',
        total: '.total-figure .flap-said',
      })
      const field = row.querySelector<HTMLInputElement>('input[data-name]')!
      const style = getComputedStyle(field)
      const rect = boxFrom(field.getBoundingClientRect(), origin)
      const padding = parseFloat(style.paddingLeft) || 0
      parts.name = {
        ...wordsIn(field, rect, false, field.value || field.placeholder),
        weight: field.value ? style.fontWeight : '300',
        length: null,
        x: rect.x + padding,
        room: rect.w - 2 * padding,
      }
      const edge = view.y + (box.y < view.y ? 0 : view.h)
      sides.set(id, {
        box: gone ? { ...box, y: edge, h: 0 } : box,
        standing: false,
        ground: leads ? 'accent' : 'ink',
        divided: false,
        gone,
        parts,
      })
    }
    if (gone) continue

    const cells = inView(row)
    const { holder: copy, copies } = copyRow(scroller, row, top, cells)
    copy.style.height = `${height}px`
    holder.append(copy)
    const at = id === undefined ? 'add' : place++
    copies.forEach((element, column) => {
      const part = cells[column].dataset.part
      // Rank and name travel as their line's parts, and so does the total's figure.
      const travels = id !== undefined && (part === 'rank' || part === 'name')
      if (travels) return void (element.style.visibility = 'hidden')
      if (part === 'total') {
        const figure = element.querySelector<HTMLElement>('.total-figure')
        if (figure) figure.style.visibility = 'hidden'
      }
      // Shown as it will lie once it is left.
      delete element.dataset.open
      for (const flap of element.querySelectorAll('.flap-over')) flap.remove()
      for (const flap of element.querySelectorAll<HTMLElement>('[data-falling]')) {
        delete flap.dataset.falling
      }
      flips.push({ element, row: at, column })
    })
    if (row === rows.at(-1)) copy.dataset.last = ''
  }
  return { sides, rest, flips, clip: cut ? view : null }
}
