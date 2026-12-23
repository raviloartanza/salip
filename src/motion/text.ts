// The letters and figures that move one by one.

/** A name letter by letter, each with its accents, and an emoji whole. */
export const graphemes = (text: string): string[] =>
  Array.from(new Intl.Segmenter().segment(text), (part) => part.segment)

export type Cell = {
  from: string
  to: string
  /** Its place in the queue, which the last figure heads. Null for one that stays as it is. */
  order: number | null
}

/**
 * The cells of a figure on its way from one value to another. They are counted from the left, where
 * the figures are set, so that nothing steps aside when one gets longer.
 */
export function rollCells(from: string, to: string): Cell[] {
  const before = [...from]
  const after = [...to]
  let queued = 0
  const cells = Array.from({ length: Math.max(before.length, after.length) }, (_, i) => ({
    from: before[i] ?? '',
    to: after[i] ?? '',
    order: null as number | null,
  }))
  for (let i = cells.length - 1; i >= 0; i--) {
    if (cells[i].from !== cells[i].to) cells[i].order = queued++
  }
  return cells
}
