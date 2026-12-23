// The sizes of the line on a block (DESIGN.md, Typography). No stylesheet knows how long a name is in
// its typeface, so the text is measured: one size for all names, and with it one for all totals and
// all ranks, and then each name takes the width of the typeface that its block has room for.

import { advancesOf } from '@/motion/text'

const NARROWEST = 62
const SPARE = 2
/** Of the name's size: the rank, and the space between the parts of a line (globals.css). */
const RANK = 0.36
const GAP = 0.24
const SMALLEST_RANK = 16
/** How far the letters of Archivo reach, in ems: ascenders to descenders, and capitals alone. */
const LETTERS = 0.93
const CAPITALS = 0.73
/** Of a block's width: what the letters fill at their largest, and at least. */
const FILL = 0.78
const LEAST = 0.45

export const rankSize = (name: number): number => Math.max(SMALLEST_RANK, name * RANK)

/** The least that a name is, whatever its length. */
const leastSize = (width: number, height: number) =>
  Math.min((LEAST * width) / CAPITALS, height / 8)

/**
 * The lengths of a line's parts at width 62: the rank per pixel of its own size, 0 where there is
 * none, and the others per pixel of the name's.
 */
export type Line = { rank: number; name: number; total: number }

/**
 * The size of the name, on which the whole line hangs: the largest at which the letters fill 78% of
 * the block while the longest line, its name narrowed to 62, fits in `room`, and never less than 45%
 * of the block or an eighth of the height, whichever is smaller. A name that is then too long is cut.
 */
export function lineSize({
  width,
  height,
  room,
  lines,
}: {
  /** Of a block. */
  width: number
  height: number
  /** The length that a line may have. */
  room: number
  lines: Line[]
}): number {
  const largest = (FILL * width) / LETTERS
  const least = leastSize(width, height)
  const fits = lines.map(({ rank, name, total }) => {
    const rest = name + total + GAP * (rank ? 2 : 1)
    const size = room / (rest + RANK * rank)
    // Under 16 px the rank does not shrink, and the others share what it leaves.
    return rank && size * RANK < SMALLEST_RANK ? (room - SMALLEST_RANK * rank) / rest : size
  })
  return Math.max(0, Math.floor(Math.max(least, Math.min(largest, ...fits))))
}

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

/** A text's length along its line, as it is now set. A line on a block stands upright. */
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

/** Sets the texts at `stretch`, which they keep, ready to be measured. */
function setAt(elements: HTMLElement[], stretch: number) {
  for (const element of elements) element.style.fontStretch = `${stretch}%`
}

/**
 * Narrows the letters of each `text` as far as its `room` asks, from the width it prefers, by the
 * width of `set`, which holds it. All at once: every look at the lengths is one layout, however many
 * there are.
 */
function narrow(
  items: { text: HTMLElement; set: HTMLElement; width: number; room: number }[],
  upright: boolean,
) {
  setAt(items.map((item) => item.set), NARROWEST)
  const narrowest = items.map((item) => length(item.text, upright))
  for (const { set, width } of items) set.style.fontStretch = `${width}%`
  const preferred = items.map((item) => length(item.text, upright))
  let open = items.map((item, i) => ({
    ...item,
    stretch: fittedStretch({ ...item, narrowest: narrowest[i], preferred: preferred[i] }),
  }))
  // Letters are not quite as narrow as their width's number says, so it may take a second look.
  while (open.length > 0) {
    for (const { set, stretch } of open) set.style.fontStretch = `${stretch}%`
    open = open
      .filter(({ text, stretch, room }) => stretch > NARROWEST && length(text, upright) > room)
      .map((item) => ({ ...item, stretch: Math.max(NARROWEST, item.stretch - 2) }))
  }
}

/** How often each list has been fitted: a fit that another has overtaken stops where it is. */
const runs = new WeakMap<HTMLElement, number>()

/** Sizes the lines of one row of blocks, a part at each turn. */
export function* fitting(list: HTMLElement): Generator<void, void> {
  const run = (runs.get(list) ?? 0) + 1
  runs.set(list, run)
  const blocks = [...list.querySelectorAll<HTMLElement>('[data-block]')].map((block) => {
    const rank = block.querySelector<HTMLElement>('[data-rank]')!
    const name = block.querySelector<HTMLElement>('[data-name]')!
    const total = block.querySelector<HTMLElement>('[data-total]')!
    return {
      block,
      line: block.querySelector<HTMLElement>('.line')!,
      rank,
      ranked: rank.classList.contains('line-rank'),
      name,
      total,
      nameBox: name.parentElement!,
      totalBox: total.parentElement!,
    }
  })
  if (!blocks.length) return
  for (const { line, nameBox, totalBox } of blocks) {
    line.style.fontSize = '100px'
    nameBox.style.fontStretch = totalBox.style.fontStretch = `${NARROWEST}%`
  }
  const lines = blocks.map(({ rank, ranked, name, total }) => ({
    rank: ranked ? rank.offsetWidth / rankSize(100) : 0,
    name: length(name, true) / 100,
    total: length(total, true) / 100,
  }))
  // Edge blocks may be wider by what the screen's corners take.
  const width = Math.min(...blocks.map(({ block }) => block.clientWidth))
  const height = list.clientHeight
  const room = blocks[0].line.clientWidth - SPARE
  // Nothing is laid out, as in a test's browser.
  if (!(width > 0 && room > 0 && lines.some((line) => line.name > 0))) {
    for (const { line, nameBox, totalBox } of blocks) {
      line.style.fontSize = nameBox.style.fontStretch = totalBox.style.fontStretch = ''
    }
    return
  }
  let size = lineSize({ width, height, room, lines })
  const setSize = () => {
    for (const { line } of blocks) line.style.fontSize = `${size}px`
  }
  setSize()
  yield
  if (runs.get(list) !== run) return

  // Measured again at the size they got: letters do not grow quite evenly, and a line that is a
  // fraction too long would lose the end of its name to an ellipsis.
  const measure = () => ({
    taken: blocks.map(
      ({ rank, ranked }) => (ranked ? rank.offsetWidth + GAP * size : 0) + GAP * size,
    ),
    names: blocks.map(({ name }) => length(name, true)),
    totals: blocks.map(({ total }) => length(total, true)),
  })
  let at = measure()
  const over = Math.max(...at.taken.map((taken, i) => (taken + at.names[i] + at.totals[i]) / room))
  const smaller = Math.max(Math.floor(leastSize(width, height)), Math.floor(size / over))
  if (over > 1 && smaller < size) {
    size = smaller
    setSize()
    at = measure()
  }

  // A total narrows where the name at 62 leaves it too little, and before anything shrinks. The
  // totals then all take that width, as they all have one size.
  for (const { totalBox } of blocks) totalBox.style.fontStretch = '100%'
  const widest = blocks.map(({ total }) => length(total, true))
  const tight = blocks.flatMap(({ total, totalBox }, i) => {
    const left = room - at.taken[i] - at.names[i]
    return widest[i] > left ? [{ text: total, set: totalBox, width: 100, room: left }] : []
  })
  narrow(tight, true)
  const narrowest = Math.min(100, ...tight.map(({ set }) => parseFloat(set.style.fontStretch)))
  for (const { totalBox } of blocks) totalBox.style.fontStretch = `${narrowest}%`

  // And each name takes what its own line has left.
  const totals = blocks.map(({ total }) => length(total, true))
  narrow(
    blocks.map(({ name, nameBox }, i) => ({
      text: name,
      set: nameBox,
      width: 100,
      room: room - at.taken[i] - totals[i],
    })),
    true,
  )
  yield
  if (runs.get(list) !== run) return
  kern(blocks)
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
    for (const { name } of bands) name.style.fontSize = '100px'
    setAt(
      bands.map((band) => band.name),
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
  for (const { name } of bands) name.style.fontSize = `${size}px`
  narrow(
    bands.map(({ name }, i) => ({ text: name, set: name, width: 125, room: rooms[i].along })),
    upright,
  )
}

/** All of it at once, before anything is painted or measured. */
export function fitBlocks(list: HTMLElement) {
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
 * The letters that roll in over a name, spaced as the name itself is. All names are measured before
 * any letter is spaced, so that the page is laid out once for the lot.
 */
function kern(blocks: Record<'block' | 'name', HTMLElement>[]) {
  const found = blocks.map(({ block, name }) => {
    const letters = [...block.querySelectorAll<HTMLElement>('[data-letters] > [data-ch]')]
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
