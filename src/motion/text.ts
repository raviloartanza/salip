// The letters and figures that move one by one.

/** A name letter by letter, each with its accents, and an emoji whole. */
export const graphemes = (text: string): string[] =>
  Array.from(new Intl.Segmenter().segment(text), (part) => part.segment)

/**
 * The room each letter takes along a word that reads upwards, kerned as the word is. Drawn one by one
 * they are not, and the word would jump as they give way to it. Empty where nothing is laid out.
 */
export function advancesOf(word: Element, letters: string[]): number[] {
  const text = word.firstChild
  if (!(text instanceof Text)) return []
  const range = document.createRange()
  let at = 0
  return letters.map((letter) => {
    range.setStart(text, at)
    at += letter.length
    range.setEnd(text, at)
    return range.getBoundingClientRect?.().height ?? 0
  })
}

export type Cell = {
  from: string
  to: string
  /** Its place in the queue, which the last figure heads. Null for one that stays as it is. */
  order: number | null
}

/**
 * The cells of a figure on its way from one value to another. They are counted from the side where
 * the figure is set, `start` or `end`, so that nothing steps aside when one gets longer.
 */
export function rollCells(from: string, to: string, set: 'start' | 'end' = 'start'): Cell[] {
  const before = [...from]
  const after = [...to]
  const length = Math.max(before.length, after.length)
  const at = (figures: string[], i: number) =>
    figures[set === 'end' ? i - (length - figures.length) : i] ?? ''
  let queued = 0
  const cells = Array.from({ length }, (_, i) => ({
    from: at(before, i),
    to: at(after, i),
    order: null as number | null,
  }))
  for (let i = cells.length - 1; i >= 0; i--) {
    if (cells[i].from !== cells[i].to) cells[i].order = queued++
  }
  return cells
}
