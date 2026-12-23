// A copy of a row of the board, for what plays over it: the settle and the change of window.
/** A copy that nothing takes for what it is a copy of: it keeps only what it is styled by. */
export function copyOf<T extends HTMLElement>(element: T): T {
  const copy = element.cloneNode(true) as T
  for (const each of [copy, ...copy.querySelectorAll<HTMLElement>('*')]) {
    for (const name of ['player', 'round', 'col', 'name', 'rank', 'total', 'distance']) {
      delete each.dataset[name]
    }
    each.removeAttribute('id')
    each.removeAttribute('aria-label')
  }
  return copy
}

/** A copy of `cells` as one row of the board's own kind, each cell as wide as it was. */
export function rowOf(board: HTMLElement, row: HTMLTableRowElement, cells: HTMLTableCellElement[]) {
  const table = board.querySelector('table')!.cloneNode(false) as HTMLTableElement
  // The share of the board's height that a row takes cannot be had outside it.
  table.style.setProperty('--row', `${row.offsetHeight}px`)
  // A row of the head stays one, and keeps its type.
  const body = table.appendChild(
    document.createElement(row.parentElement!.tagName === 'THEAD' ? 'thead' : 'tbody'),
  )
  const copied = body.appendChild(copyOf(row.cloneNode(false) as HTMLTableRowElement))
  let width = 0
  for (const cell of cells) {
    const copy = copied.appendChild(copyOf(cell))
    copy.style.width = `${cell.offsetWidth}px`
    copy.style.height = `${cell.offsetHeight}px`
    width += cell.offsetWidth
  }
  table.style.width = `${width}px`
  return table
}
