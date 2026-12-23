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

/** Sets the texts at `size` and `stretch`, which they keep, ready to be measured. */
function setAt(elements: HTMLElement[], size: number, stretch: number) {
  for (const element of elements) {
    element.style.fontSize = `${size}px`
    element.style.fontStretch = `${stretch}%`
  }
}

/**
 * Narrows the letters of each element as far as its `room` asks, from the width it prefers. All at
 * once: every look at the lengths is one layout, however many elements there are.
 */
function narrow(
  items: { element: HTMLElement; width: number; size: number; room: number }[],
  upright = false,
) {
  for (const { element, size } of items) {
    element.style.fontSize = `${size}px`
    element.style.fontStretch = `${NARROWEST}%`
  }
  const narrowest = items.map((item) => length(item.element, upright))
  for (const { element, width } of items) element.style.fontStretch = `${width}%`
  const preferred = items.map((item) => length(item.element, upright))
  let open = items.map(({ element, width, room }, i) => ({
    element,
    room,
    stretch: fittedStretch({ room, narrowest: narrowest[i], preferred: preferred[i], width }),
  }))
  // Letters are not quite as narrow as their width's number says, so it may take a second look.
  while (open.length > 0) {
    for (const { element, stretch } of open) element.style.fontStretch = `${stretch}%`
    open = open
      .filter(
        ({ element, stretch, room }) => stretch > NARROWEST && length(element, upright) > room,
      )
      .map((item) => ({ ...item, stretch: Math.max(NARROWEST, item.stretch - 2) }))
  }
}

/** Sizes the names, totals, and ranks of one row of columns, a part at each turn. */
export function* fitting(list: HTMLElement): Generator<void, void> {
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
  // The room across a column, the same for all of one group. The name's parent holds that room.
  const across = groups.map((group) =>
    Math.min(...group.map((c) => c.name.parentElement!.clientWidth)),
  )

  // The totals first: the names get the height that they leave.
  setAt(
    groups.flat().map((c) => c.total),
    100,
    NARROWEST,
  )
  const longestTotal = groups.map((group) =>
    Math.max(...group.map((c) => length(c.total, false))),
  )
  // Nothing is laid out, as in a test's browser.
  if (!groups.every((_, i) => across[i] > 0 && longestTotal[i] > 0)) return
  const height = list.clientHeight
  const totals = groups.map((group, i) =>
    totalSize({
      width: across[i],
      longest: longestTotal[i],
      tallest: height * (group[0].wide ? TALLEST_WIDE : TALLEST),
    }),
  )
  narrow(
    groups.flatMap((group, i) =>
      group.map((c) => ({ element: c.total, width: 100, size: totals[i], room: across[i] })),
    ),
  )
  groups.forEach((group, i) => {
    for (const { rank } of group) rank.style.fontSize = `${rankSize(totals[i])}px`
  })
  // The lines of the ranks and the totals, the same in every column.
  list.style.setProperty('--cap', `${Math.max(0, ...totals)}px`)
  yield

  // A name filled to the last pixel may be rounded over it, and end in an ellipsis.
  const rooms = groups.map(
    (group) => Math.min(...group.map((c) => c.name.clientHeight)) - SPARE,
  )
  const widths = groups.map((group) => Math.min(...group.map((c) => c.column.clientWidth)))
  setAt(
    groups.flat().map((c) => c.name),
    100,
    NARROWEST,
  )
  const names = groups.map((group, i) =>
    nameSize({
      column: widths[i],
      width: across[i],
      room: rooms[i],
      longest: Math.max(...group.map((c) => length(c.name, true))),
    }),
  )
  narrow(
    groups.flatMap((group, i) =>
      group.map(({ name, lead }) => ({
        element: name,
        width: lead ? 125 : 100,
        size: names[i],
        room: rooms[i],
      })),
    ),
    true,
  )
  columns.forEach(dress)
  yield
  kern(columns)
}

/**
 * The champions' names of the last picture: one size for all, as large as the bands allow, on one
 * line or on two where a name of several words stands larger so, then each as wide as fits.
 */
export function fitChampions(list: HTMLElement) {
  const bands = [...list.querySelectorAll<HTMLElement>('.champion')].map((band) => ({
    band,
    name: band.querySelector<HTMLElement>('[data-name]')!,
    total: band.querySelector<HTMLElement>('[data-total]')!,
  }))
  for (const { name } of bands) {
    name.removeAttribute('style')
    delete name.dataset.lines
  }
  if (!bands.length || !bands[0].band.clientWidth) return
  const upright = getComputedStyle(bands[0].name).writingMode.startsWith('vertical')
  const px = (value: string) => parseFloat(value) || 0
  const rooms = bands.map(({ band, total }) => {
    const style = getComputedStyle(band)
    const width = band.clientWidth - px(style.paddingLeft) - px(style.paddingRight)
    const height = band.clientHeight - px(style.paddingTop) - px(style.paddingBottom)
    const beside = total.offsetWidth + px(style.columnGap) + SPARE
    if (!upright) return { along: width - beside, across: height }
    // A name that runs up the screen has the total beside it, or under its start in a narrow band.
    return style.flexDirection === 'row'
      ? { along: height - SPARE, across: width - beside }
      : { along: height - total.offsetHeight - px(style.rowGap) - SPARE, across: width }
  })

  /** The largest size of each name on `lines` lines. */
  const largest = (lines: 1 | 2) => {
    for (const { name } of bands) {
      if (lines === 2 && name.children.length) name.dataset.lines = '2'
      else delete name.dataset.lines
    }
    setAt(
      bands.map((band) => band.name),
      100,
      NARROWEST,
    )
    return bands.map(({ name }, i) => {
      const count = name.dataset.lines ? 2 : 1
      const longest = length(name, upright)
      if (!longest) return 0
      return Math.max(
        0,
        // Its lines, and the room above and below them for what reaches out.
        Math.floor(Math.min(rooms[i].across / (count + 0.12), (100 * rooms[i].along) / longest)),
      )
    })
  }
  const one = largest(1)
  const two = largest(2)
  const size = Math.min(...bands.map((_, i) => Math.max(one[i], two[i])))
  if (!size) return
  bands.forEach(({ name }, i) => {
    // On two lines only where one line would have it smaller than it can be.
    if (one[i] >= size || !name.children.length) delete name.dataset.lines
  })
  narrow(
    bands.map(({ name }, i) => ({ element: name, width: 125, size, room: rooms[i].along })),
    upright,
  )
}

/** All of it at once, before anything is painted or measured. */
export function fitColumns(list: HTMLElement) {
  const parts = fitting(list)
  while (!parts.next().done);
}

/**
 * The same, each part in a task of its own, for a first view: drawn and fitted in one go it would
 * hold back a tap on a slow phone for longer than a tap may wait. It begins once the view is on the
 * screen, so that whoever asks about the view before then finds it laid out. Returns what calls it
 * off.
 */
export function fitInTurns(list: HTMLElement, done: () => void): () => void {
  const parts = fitting(list)
  let timer: ReturnType<typeof setTimeout> | undefined
  const turn = () => {
    if (parts.next().done) done()
    else timer = setTimeout(turn)
  }
  const frame = requestAnimationFrame(() => (timer = setTimeout(turn)))
  return () => {
    cancelAnimationFrame(frame)
    clearTimeout(timer)
  }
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

/**
 * The letters that roll in over a name, spaced as the name itself is. All names are measured before
 * any letter is spaced, so that the page is laid out once for the lot.
 */
function kern(columns: Record<'column' | 'name', HTMLElement>[]) {
  const found = columns.map(({ column, name }) => {
    const letters = [...column.querySelectorAll<HTMLElement>('[data-letters] > [data-ch]')]
    const advances = letters.length
      ? advancesOf(
          name,
          letters.map((letter) => letter.dataset.ch!),
        )
      : []
    return { letters, advances }
  })
  for (const { letters, advances } of found) {
    letters.forEach((letter, i) => {
      if (advances[i]) letter.style.inlineSize = `${advances[i]}px`
    })
  }
}
