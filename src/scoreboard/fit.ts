// The sizes of the columns (DESIGN.md, Typography). No stylesheet knows how long a name is in its
// typeface, so the text is measured: one size for the names and one for the totals, the leader's
// sized by the same rule in the wider column.

import { advancesOf } from '@/motion/text'

const NARROWEST = 62
const SPARE = 2
/** The most that a total takes of the height, in a column and in a wider one. */
const TALLEST = 0.16
const TALLEST_WIDE = 0.2
/** A rank's size against its total's, and the smallest size of the type scale. */
const RANK = 0.5
const SMALLEST = 14

const whole = (size: number) => Math.max(0, Math.floor(size))

/** The leader's width against that of another column: 1.75, and never over 56% of the screen. */
export const wideShare = (wide: number, plain: number): number =>
  wide === 1 && plain > 0 ? Math.min(1.75, (0.56 / 0.44) * plain) : 1.75

/**
 * The size of the names: it fills the column's width while the longest name, narrowed to 62, still
 * fits the height. The floor is 45% of the column, but no more than a sixth of the height: a wide
 * column would otherwise set "Player 1" longer than the screen. `longest` is at 100 px.
 */
export const nameSize = ({
  column,
  width,
  room,
  longest,
}: {
  column: number
  width: number
  room: number
  longest: number
}): number =>
  whole(Math.max(Math.min(column * 0.45, room / 6), Math.min(width, (room / longest) * 100)))

/** The size of the totals. `longest` is at 100 px and width 62. */
export const totalSize = ({
  width,
  longest,
  tallest,
}: {
  width: number
  longest: number
  tallest: number
}): number => whole(Math.min(tallest, (width / longest) * 100))

/** The size of the ranks. A total of seven figures shrinks its own digits, not the ranks. */
export const rankSize = (total: number): number => Math.max(SMALLEST, Math.round(total * RANK))

/** The width of the typeface a text takes: its preferred one, or as much narrower as the room asks. */
export function fittedStretch({
  room,
  narrowest,
  preferred,
  width,
}: {
  room: number
  /** The text's length at width 62, and at the preferred width. */
  narrowest: number
  preferred: number
  width: number
}): number {
  if (preferred <= room) return width
  const share = (room - narrowest) / (preferred - narrowest)
  return Math.max(NARROWEST, Math.floor(NARROWEST + (width - NARROWEST) * share))
}

/** A text's length along its line, as it is now set. A name runs up its column. */
function length(element: HTMLElement, upright: boolean): number {
  const text = document.createRange()
  text.selectNodeContents(element)
  const box = text.getBoundingClientRect?.()
  return (upright ? box?.height : box?.width) ?? 0
}

/*
 * Elements are measured together: all set, and then all read, so that the page is laid out once for
 * the lot and not once for each.
 */

/** The lengths of the texts at `size` and `stretch`, which they keep. */
function lengthsAt(elements: HTMLElement[], size: number, stretch: number, upright = false) {
  for (const element of elements) {
    element.style.fontSize = `${size}px`
    element.style.fontStretch = `${stretch}%`
  }
  return elements.map((element) => length(element, upright))
}

/** Narrows the letters of each element as far as `room` asks, from the width it prefers. */
function narrow(
  items: { element: HTMLElement; width: number }[],
  { size, room }: { size: number; room: number },
  upright = false,
) {
  const elements = items.map((item) => item.element)
  const narrowest = lengthsAt(elements, size, NARROWEST, upright)
  for (const { element, width } of items) element.style.fontStretch = `${width}%`
  const preferred = elements.map((element) => length(element, upright))
  let open = items.map(({ element, width }, i) => ({
    element,
    stretch: fittedStretch({ room, narrowest: narrowest[i], preferred: preferred[i], width }),
  }))
  // Letters are not quite as narrow as their width's number says, so it may take a second look.
  while (open.length > 0) {
    for (const { element, stretch } of open) element.style.fontStretch = `${stretch}%`
    open = open
      .filter(({ element, stretch }) => stretch > NARROWEST && length(element, upright) > room)
      .map(({ element, stretch }) => ({ element, stretch: Math.max(NARROWEST, stretch - 2) }))
  }
}

/** Sizes the names, totals, and ranks of one row of columns. */
export function fitColumns(list: HTMLElement) {
  const columns = [...list.querySelectorAll<HTMLElement>('[data-column]')].map((column) => ({
    column,
    rank: column.querySelector<HTMLElement>('[data-rank]')!,
    name: column.querySelector<HTMLElement>('[data-name]')!,
    total: column.querySelector<HTMLElement>('[data-total]')!,
    wide: column.hasAttribute('data-wide'),
    lead: column.hasAttribute('data-lead'),
  }))
  list.style.removeProperty('--cap')
  for (const { rank, name, total } of columns) {
    for (const element of [rank, name, total]) element.removeAttribute('style')
  }
  const groups = [columns.filter((c) => c.wide), columns.filter((c) => !c.wide)].filter(
    (group) => group.length > 0,
  )
  /** The room across a column, the same for all of one group. The name's parent holds that room. */
  const across = (group: typeof columns) =>
    Math.min(...group.map((c) => c.name.parentElement!.clientWidth))

  // The totals first: the names get the height that they leave.
  let tallest = 0
  for (const group of groups) {
    const width = across(group)
    const totals = group.map((c) => c.total)
    const longest = Math.max(...lengthsAt(totals, 100, NARROWEST))
    // Nothing is laid out, as in a test's browser.
    if (!(width > 0 && longest > 0)) return
    const share = group[0].wide ? TALLEST_WIDE : TALLEST
    const size = totalSize({ width, longest, tallest: list.clientHeight * share })
    narrow(
      totals.map((element) => ({ element, width: 100 })),
      { size, room: width },
    )
    for (const { rank } of group) rank.style.fontSize = `${rankSize(size)}px`
    tallest = Math.max(tallest, size)
  }
  // The lines of the ranks and the totals, the same in every column.
  list.style.setProperty('--cap', `${tallest}px`)

  for (const group of groups) {
    // A name filled to the last pixel may be rounded over it, and end in an ellipsis.
    const room = Math.min(...group.map((c) => c.name.clientHeight)) - SPARE
    const names = group.map((c) => c.name)
    const longest = Math.max(...lengthsAt(names, 100, NARROWEST, true))
    const size = nameSize({
      column: Math.min(...group.map((c) => c.column.clientWidth)),
      width: across(group),
      room,
      longest,
    })
    narrow(
      group.map(({ name, lead }) => ({ element: name, width: lead ? 125 : 100 })),
      { size, room },
      true,
    )
  }
  columns.forEach(dress)
  columns.forEach(kern)
}

/**
 * The widths go where a stylesheet can widen them again, and what rolls over a name or a total is
 * set as that is.
 */
function dress({ column, name, total }: Record<'column' | 'name' | 'total', HTMLElement>) {
  for (const element of [name, total]) {
    element.style.setProperty('--stretch', element.style.fontStretch)
    element.style.removeProperty('font-stretch')
  }
  const letters = column.querySelector<HTMLElement>('[data-letters]')
  if (letters) letters.style.cssText = name.style.cssText
  const figures = column.querySelector<HTMLElement>('.column-over.column-total')
  if (figures) figures.style.cssText = total.style.cssText
}

/** The letters that roll in over a name, spaced as the name itself is. */
function kern({ column, name }: Record<'column' | 'name', HTMLElement>) {
  const letters = [...column.querySelectorAll<HTMLElement>('[data-letters] > [data-ch]')]
  if (!letters.length) return
  const advances = advancesOf(
    name,
    letters.map((letter) => letter.dataset.ch!),
  )
  letters.forEach((letter, i) => {
    if (advances[i]) letter.style.inlineSize = `${advances[i]}px`
  })
}
