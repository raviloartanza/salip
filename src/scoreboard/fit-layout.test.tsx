// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Blocks } from './block'
import { fitBlocks } from './fit'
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

/** A text's length: by its letters, their size, and how narrow they are, as they are inherited. */
function length(node: Node): number {
  const element = (node.nodeType === Node.TEXT_NODE ? node.parentElement : node) as HTMLElement
  const set = (name: 'fontSize' | 'fontStretch' | 'wordSpacing') => {
    for (let at: HTMLElement | null = element; at; at = at.parentElement) {
      if (at.style[name]) return parseFloat(at.style[name])
    }
  }
  const size = set('fontSize') ?? 16
  const stretch = set('fontStretch') ?? 100
  // What is added to a space, in ems.
  const spaces = element.textContent!.split(' ').length - 1
  const added = spaces * size * (set('wordSpacing') ?? 0)
  return (element.textContent!.length * size * (0.3 + stretch / 500) + added) | 0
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
    expect(document.querySelector<HTMLElement>('.line')!.style.fontSize).toMatch(/px$/)
  })
})

describe('the sizes of eight blocks', () => {
  it('are measured together, so that the page is laid out a few times and not once a block', () => {
    const { standings } = eight()
    render(<Blocks standings={standings} label="Standings" rising />)
    list = document.querySelector('ol')!

    fitBlocks(list!)

    expect(list!.querySelector<HTMLElement>('.line-name')!.style.fontStretch).toMatch(/%$/)
    expect(layouts).toBeLessThanOrEqual(12)
  })
})

// At width 62 a space is nearly gone, and two words read as one.
describe('a name of two words that is narrowed', () => {
  it('has a wider space between them, and is measured with it', () => {
    // A line long enough that a short name stands in it at its own width.
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(function (this: Element) {
      return this.classList.contains('line') ? 600 : 160
    })
    const { standings } = snapshotOf({ 'Christopher Alexander': [145], Dina: [131] })
    render(<Blocks standings={standings} label="Standings" />)
    list = document.querySelector('ol')!

    fitBlocks(list!)

    const [narrowed, whole] = [...list!.querySelectorAll<HTMLElement>('.line-name')]
    expect(parseFloat(narrowed.style.wordSpacing)).toBeGreaterThan(0)
    expect(parseFloat(narrowed.style.fontStretch)).toBeLessThan(100)
    expect(whole.style.wordSpacing).toBe('')
    expect(whole.style.fontStretch).toBe('100%')
  })
})

// Letters do not grow quite evenly with their size: what was measured small may not fit large.
describe('a line that is longer at its size than it was measured', () => {
  it('takes a smaller size, so that its name is not cut', () => {
    const measured = Range.prototype.getBoundingClientRect
    Range.prototype.getBoundingClientRect = function (this: Range) {
      const box = measured.call(this)
      // A tenth longer than in proportion, at every size but the one of the first look.
      const small = this.startContainer.parentElement!.closest<HTMLElement>('.line')!.style.fontSize === '100px'
      const grown = small ? box.height : box.height * 1.1
      return { width: grown, height: grown } as DOMRect
    }
    // Blocks wide enough that the length of the line sets the size.
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(function (this: Element) {
      return this.classList.contains('line') ? 800 : 600
    })
    const { standings } = snapshotOf({ Christopher: [145], Dina: [131] })
    render(<Blocks standings={standings} label="Standings" />)
    list = document.querySelector('ol')!

    fitBlocks(list!)

    const line = list!.querySelector<HTMLElement>('.line')!
    const range = document.createRange()
    const needed = ['[data-name]', '[data-total]'].map((part) => {
      range.selectNodeContents(line.querySelector(part)!)
      return range.getBoundingClientRect().height
    })
    // The room less the two gaps beside a rank, which is not laid out here.
    expect(needed[0] + needed[1]).toBeLessThanOrEqual(800 - 2 - 0.48 * parseFloat(line.style.fontSize))
  })
})

