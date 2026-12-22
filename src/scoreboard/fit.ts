const NARROWEST = 50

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
 * A name too long for its lane first narrows its letters, down to width 50, and only then ends in an
 * ellipsis. No stylesheet can do that alone.
 */
export function fitNames(names: HTMLElement[]) {
  for (const name of names) name.style.fontStretch = ''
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
}
