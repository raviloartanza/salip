// The sizes of the columns (DESIGN.md, Typography). No stylesheet knows how long a name is in its
// typeface, so the text is measured: one size for the names and one for the totals, the leader's
// sized by the same rule in the wider column.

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

/** The length of `element`'s text at `size` and `stretch`, which it keeps. */
function lengthAt(element: HTMLElement, size: number, stretch: number, upright = false) {
  element.style.fontSize = `${size}px`
  element.style.fontStretch = `${stretch}%`
  return length(element, upright)
}

/** Narrows `element`'s letters as far as `room` asks. */
function narrow(
  element: HTMLElement,
  { size, width, room }: { size: number; width: number; room: number },
  upright = false,
) {
  const narrowest = lengthAt(element, size, NARROWEST, upright)
  const preferred = lengthAt(element, size, width, upright)
  let stretch = fittedStretch({ room, narrowest, preferred, width })
  // Letters are not quite as narrow as their width's number says, so it may take a second look.
  while (lengthAt(element, size, stretch, upright) > room && stretch > NARROWEST) {
    stretch = Math.max(NARROWEST, stretch - 2)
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
    const longest = Math.max(...group.map((c) => lengthAt(c.total, 100, NARROWEST)))
    // Nothing is laid out, as in a test's browser.
    if (!(width > 0 && longest > 0)) return
    const share = group[0].wide ? TALLEST_WIDE : TALLEST
    const size = totalSize({ width, longest, tallest: list.clientHeight * share })
    for (const { rank, total } of group) {
      narrow(total, { size, width: 100, room: width })
      rank.style.fontSize = `${rankSize(size)}px`
    }
    tallest = Math.max(tallest, size)
  }
  // The lines of the ranks and the totals, the same in every column.
  list.style.setProperty('--cap', `${tallest}px`)

  for (const group of groups) {
    // A name filled to the last pixel may be rounded over it, and end in an ellipsis.
    const room = Math.min(...group.map((c) => c.name.clientHeight)) - SPARE
    const longest = Math.max(...group.map((c) => lengthAt(c.name, 100, NARROWEST, true)))
    const size = nameSize({
      column: Math.min(...group.map((c) => c.column.clientWidth)),
      width: across(group),
      room,
      longest,
    })
    for (const { name, lead } of group) {
      narrow(name, { size, width: lead ? 125 : 100, room }, true)
    }
  }
  columns.forEach(dress)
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
