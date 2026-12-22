const NARROWEST = 50
/** The smallest that a name's letters get, against the size its lane gives them. */
const SMALLEST = 0.6

/** How much of a name there is room for: 1 or more when all of it shows. */
function room(name: HTMLElement): number {
  const text = document.createRange()
  text.selectNodeContents(name)
  // Measured to the fraction of a pixel, which is all it takes to draw the ellipsis; `scrollWidth`
  // is rounded and would miss it.
  const wide = text.getBoundingClientRect?.().width ?? 0
  return wide > 0 ? name.getBoundingClientRect().width / wide : 1
}

/**
 * A name too long for its lane first narrows its letters, down to width 50, then makes them smaller,
 * to no less than 60% of their size, and only then ends in an ellipsis (DESIGN.md, Typography). No
 * stylesheet can do that alone.
 */
export function fitNames(names: HTMLElement[]) {
  for (const name of names) name.style.fontStretch = name.style.fontSize = ''
  let tight = names.filter((name) => room(name) < 1)
  // A name is not quite as narrow as its letters' width says, so it may take a second look. The
  // last one goes all the way.
  for (let look = 1; look <= 3 && tight.length > 0; look++) {
    const wanted = tight.map((name) => {
      const width = Math.floor(parseFloat(getComputedStyle(name).fontStretch) * room(name))
      return look === 3 ? NARROWEST : Math.max(NARROWEST, width)
    })
    tight.forEach((name, index) => (name.style.fontStretch = `${wanted[index]}%`))
    tight = tight.filter((name, index) => wanted[index] > NARROWEST && room(name) < 1)
  }
  // What is as narrow as it gets and still does not fit.
  for (const name of names.filter((name) => room(name) < 1)) {
    const full = parseFloat(getComputedStyle(name).fontSize)
    let size = full
    // Letters do not scale to the pixel, so this too may take a second look.
    for (let look = 1; look <= 3 && size > full * SMALLEST && room(name) < 1; look++) {
      size = look === 3 ? full * SMALLEST : Math.max(full * SMALLEST, Math.floor(size * room(name)))
      name.style.fontSize = `${size}px`
    }
  }
}

/** The widths that a champion's name is tried in, widest first. */
const WIDTHS = [125, 100, 75, NARROWEST]
const LINE_HEIGHT = 0.9
/** A name is narrowed only when at full width it would be smaller than both of these shares: of the
 * height there is for it, and of its width. */
const TALL_ENOUGH = 0.45
const WIDE_ENOUGH = 0.18
/** How much larger two lines have to set a name than one to be worth the break. */
const WORTH_BREAKING = 1.4
/** A name this short stays on one line, so that "Team 9" and "Team 10" are set alike. */
const SHORT = 10

/** The two lines of nearly the same length that the words of a name make, or nothing for one word. */
function halves(name: string): [string, string] | null {
  const words = name.split(/\s+/).filter(Boolean)
  let best: [string, string] | null = null
  for (let cut = 1; cut < words.length; cut++) {
    const pair: [string, string] = [words.slice(0, cut).join(' '), words.slice(cut).join(' ')]
    const longer = (lines: [string, string]) => Math.max(lines[0].length, lines[1].length)
    if (!best || longer(pair) < longer(best)) best = pair
  }
  return best
}

/** The height that a name has in its band: what the label and the total leave, where they are
 * stacked on one another. */
function heightFor(box: HTMLElement): number {
  const band = box.parentElement!
  const style = getComputedStyle(band)
  let height = band.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
  if (style.flexDirection === 'column') {
    for (const other of band.children) {
      if (other !== box) height -= (other as HTMLElement).offsetHeight + parseFloat(style.rowGap)
    }
  }
  return height
}

/**
 * A champion's name as wide and large as fits its band, on one line or on two. It is never cut
 * short: a name too long at full width narrows its letters instead.
 */
export function fitChampion(box: HTMLElement) {
  const text = box.firstElementChild as HTMLElement
  // Only what is set here: the finale may be moving this name. Widths are read as laid out, which
  // no transform changes.
  for (const property of ['font-size', 'font-stretch', 'white-space', 'width']) {
    text.style.removeProperty(property)
  }
  const width = box.clientWidth
  if (!width) return
  const height = heightFor(box)
  const name = text.textContent!
  const lines = name.length > SHORT ? halves(name) : null
  const probe = 100
  text.style.fontSize = `${probe}px`
  text.style.whiteSpace = 'pre'
  /** The width of the longest line of `shown` at the probed size. */
  const wide = (shown: string) => {
    text.textContent = shown
    const found = text.offsetWidth
    text.textContent = name
    return found
  }
  const sizeAt = (longest: number, count: number) =>
    Math.min((width / longest) * probe, height / (count * LINE_HEIGHT))
  const tries = WIDTHS.map((stretch) => {
    text.style.fontStretch = `${stretch}%`
    const longest = wide(name)
    const one = { stretch, longest, size: sizeAt(longest, 1), two: false }
    if (!lines) return one
    const split = wide(lines.join('\n'))
    const two = { stretch, longest: split, size: sizeAt(split, 2), two: true }
    return two.size >= one.size * WORTH_BREAKING ? two : one
  })
  const largest = tries.reduce((best, option) => (option.size > best.size ? option : best))
  const enough = Math.min(height * TALL_ENOUGH, width * WIDE_ENOUGH, largest.size)
  const chosen = tries.find((option) => option.size >= enough) ?? largest
  const size = Math.floor(chosen.size)
  text.style.fontSize = `${size}px`
  text.style.fontStretch = `${chosen.stretch}%`
  text.style.whiteSpace = chosen.two ? 'normal' : 'nowrap'
  // As wide as the longer of the two lines, which is what makes the browser break between them.
  if (chosen.two) {
    text.style.width = `${Math.min(Math.ceil((chosen.longest * size) / probe) + 2, width)}px`
  }
  // Letters do not scale to the pixel: a step or two smaller where it came out too wide.
  for (let smaller = size - 1; smaller > size - 6; smaller--) {
    if (text.scrollWidth <= width) break
    text.style.fontSize = `${smaller}px`
  }
}
