// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Columns } from './column'
import { fitColumns } from './fit'
import { Scoreboard } from './scoreboard'
import { snapshotOf } from './testing'

/**
 * A browser lays the page out again for a read that follows a write. jsdom lays out nothing, so the
 * lengths are made up here, and every read after a change of the list is counted.
 */
let layouts = 0
let reads = 0
let seen = ''
let list: HTMLElement | undefined

function read<T>(value: T): T {
  reads++
  const now = list?.outerHTML ?? ''
  if (now !== seen) layouts++
  seen = now
  return value
}

/** A text's length: by its letters, their size, and how narrow they are. */
function length(node: Node): number {
  const element = (node.nodeType === Node.TEXT_NODE ? node.parentElement : node) as HTMLElement
  const size = parseFloat(element.style.fontSize || '16')
  const stretch = parseFloat(element.style.fontStretch || '100')
  return (element.textContent!.length * size * (0.3 + stretch / 500)) | 0
}

beforeEach(() => {
  layouts = 0
  reads = 0
  seen = ''
  list = undefined
  Range.prototype.getBoundingClientRect = function (this: Range) {
    const found = length(this.startContainer)
    return read({ width: found, height: found } as DOMRect)
  }
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => read(160))
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(() => read(600))
})

afterEach(() => {
  delete (Range.prototype as Partial<Range>).getBoundingClientRect
  vi.restoreAllMocks()
  cleanup()
})

const eight = () =>
  snapshotOf(
    Object.fromEntries(
      ['Dina', 'Raka', 'Bimo', 'Sari', 'Christopher Alexander', 'Wulan', 'Agus', 'Maya'].map(
        (name, i) => [name, [800 - i * 90]],
      ),
    ),
  )

describe('the first view of eight players', () => {
  // A page is laid out for a read of it, inside the task that asks: drawn and measured in one task
  // it would hold back a tap on a slow phone.
  it('is measured after the task that draws it, and then measured', async () => {
    render(<Scoreboard snapshot={eight()} />)

    expect(reads).toBe(0)

    await act(() => new Promise((done) => setTimeout(done, 100)))
    expect(document.querySelector<HTMLElement>('[data-name]')!.style.fontSize).toMatch(/px$/)
  })
})

describe('the sizes of eight columns', () => {
  it('are measured together, so that the page is laid out a few times and not once a column', () => {
    const { standings } = eight()
    render(<Columns standings={standings} wide={new Set([standings[0].id])} label="Standings" rising />)
    list = document.querySelector('ol')!

    fitColumns(list!)

    expect(list!.querySelector<HTMLElement>('[data-name]')!.style.getPropertyValue('--stretch')).toMatch(/%$/)
    expect(layouts).toBeLessThanOrEqual(12)
  })
})
