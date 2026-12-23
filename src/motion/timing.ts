// What the effects read of the motion tokens (DESIGN.md, Motion), which the stylesheet defines.

/** All that is left of the motion under the reduced-motion preference, in seconds. */
export const FADE = 0.15

/** A duration as the stylesheet reports it, which a build may write as `.3s` or `300ms`. */
export function secondsOf(written: string): number {
  const text = written.trim()
  return text.endsWith('ms') ? parseFloat(text) / 1000 : parseFloat(text)
}

/** The four numbers of a `cubic-bezier()`. */
export const bezierOf = (written: string): number[] =>
  written.slice(written.indexOf('(') + 1, written.lastIndexOf(')')).split(',').map(Number)
