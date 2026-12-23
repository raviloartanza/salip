// How a figure of the board is set. A long one is narrowed, and every one is told how wide it is, in
// ems of Archivo, so that the stylesheet can keep it inside its column (DESIGN.md, Typography). The
// figures are tabular, so their number says it: the minus sign is a little wider than a digit, which
// the number at width 100 and 62 allows for.

import type { CSSProperties } from 'react'

export function figure(text: string, longest: number) {
  const long = text.length > longest
  return {
    long: long || undefined,
    width: { '--em': Math.max(1, text.length) * (long ? 0.44 : 0.61) } as CSSProperties,
  }
}
