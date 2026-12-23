// The width of the typeface that a measured text takes. At width 62 the space of Archivo is down to
// an eighth of the size and two words read as one, so it is widened by as much as the letters narrow
// (DESIGN.md, Typography). Set together, so that whoever measures the text measures the space too.

const NARROWEST = 62
/** What a space gets at the narrowest, in ems, and the stylesheet where it narrows on its own. */
const ADDED = 0.12

/** Sets the width, or with null leaves it to the stylesheet. */
export function setStretch(element: HTMLElement, stretch: number | null) {
  element.style.fontStretch = stretch === null ? '' : `${stretch}%`
  const narrowed = stretch === null ? 0 : (100 - stretch) / (100 - NARROWEST)
  element.style.wordSpacing = narrowed > 0 ? `${+(ADDED * narrowed).toFixed(3)}em` : ''
}
