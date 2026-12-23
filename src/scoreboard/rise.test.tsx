// @vitest-environment jsdom
// The first view of the Scoreboard: its columns rise, its names and totals roll in (DESIGN.md,
// Effects). The stylesheet plays it; the component says when, and takes it all away afterwards.
import { act, cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createMemory } from './memory'
import { Scoreboard } from './scoreboard'
import { snapshotOf } from './testing'

/** The animations of the stylesheet, which this browser does not run, as one that ends on call. */
let end: () => void
beforeEach(() => {
  const finished = new Promise<void>((done) => (end = done))
  Element.prototype.getAnimations = () => [{ finished } as unknown as Animation]
})
afterEach(() => {
  cleanup()
  delete (Element.prototype as { getAnimations?: unknown }).getAnimations
})

// The view asks for the animations once its first frame is painted.
const played = () =>
  act(async () => {
    await new Promise((done) => requestAnimationFrame(() => setTimeout(done)))
    end()
  })
const list = () => screen.getByRole('list', { name: 'Standings' })
const columns = () => within(list()).getAllByRole('listitem')
const letters = (column: HTMLElement) =>
  [...column.querySelectorAll<HTMLElement>('.column-name [data-ch]')].map((c) => c.dataset.ch)

const rows = { Raka: [5], Dina: [12] }

describe('the first view', () => {
  it('raises each column after the one before it, and rolls in what it holds', () => {
    render(<Scoreboard snapshot={snapshotOf(rows)} />)

    expect(list().hasAttribute('data-rise')).toBe(true)
    expect(columns().map((column) => column.style.getPropertyValue('--i'))).toEqual(['0', '1'])
    expect(letters(columns()[0])).toEqual(['D', 'i', 'n', 'a'])
    expect(columns()[0].querySelectorAll('.column-total [data-ch]')).toHaveLength(2)
  })

  it('keeps the name and the total readable as words, with the letters out of sight of a reader', () => {
    render(<Scoreboard snapshot={snapshotOf(rows)} />)
    const [first] = columns()

    expect(first.querySelector('[data-name]')!.textContent).toBe('Dina')
    expect(first.querySelector('[data-total]')!.textContent).toBe('12')
    expect(first.textContent).toBe('1LeaderDina12')
    for (const letter of first.querySelectorAll('[data-ch]')) {
      expect(letter.closest('[aria-hidden="true"]')).not.toBeNull()
    }
  })

  it('leaves the plain columns once it has played', async () => {
    render(<Scoreboard snapshot={snapshotOf(rows)} />)

    await played()

    expect(list().hasAttribute('data-rise')).toBe(false)
    expect(list().querySelectorAll('[data-ch]')).toHaveLength(0)
    // Each keeps its place from the left and nothing else, which a later view sets the same.
    expect(columns().map((column) => column.style.cssText)).toEqual(['--i: 0;', '--i: 1;'])
  })

  it('is not played again by a view that comes back', () => {
    const memory = createMemory()
    render(<Scoreboard snapshot={snapshotOf(rows)} memory={memory} />)
    cleanup()

    render(<Scoreboard snapshot={snapshotOf(rows)} memory={memory} />)

    expect(list().hasAttribute('data-rise')).toBe(false)
    expect(list().querySelectorAll('[data-ch]')).toHaveLength(0)
  })

  // The page draws a first visit until the application has its match, which may be the same one.
  it('is not played twice when another memory brings the same picture', async () => {
    const view = render(<Scoreboard snapshot={snapshotOf(rows)} />)
    await played()

    view.rerender(<Scoreboard snapshot={snapshotOf(rows)} memory={createMemory()} />)

    expect(list().hasAttribute('data-rise')).toBe(false)
  })

  it('is over when scores settle during it', () => {
    const view = render(<Scoreboard snapshot={snapshotOf(rows)} />)

    view.rerender(<Scoreboard snapshot={snapshotOf({ Raka: [50], Dina: [12] })} />)

    expect(list().hasAttribute('data-rise')).toBe(false)
  })

  it('is played by another match that takes the place of this one', async () => {
    const view = render(<Scoreboard snapshot={snapshotOf(rows)} />)
    await played()

    view.rerender(<Scoreboard snapshot={snapshotOf({ Bimo: [], Sari: [] })} />)

    expect(list().hasAttribute('data-rise')).toBe(true)
  })
})
