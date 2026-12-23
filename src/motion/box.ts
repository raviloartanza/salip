export type Box = { x: number; y: number; w: number; h: number }

/**
 * Where `element` lies in `grid`, by the layout alone: a row that is still sliding counts where it
 * will be.
 */
export function boxOf(element: HTMLElement, grid: HTMLElement): Box {
  let x = 0
  let y = 0
  for (
    let at: HTMLElement | null = element;
    at && at !== grid;
    at = at.offsetParent as HTMLElement | null
  ) {
    x += at.offsetLeft
    y += at.offsetTop
  }
  return { x, y, w: element.offsetWidth, h: element.offsetHeight }
}
