// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { type Ref, useImperativeHandle } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { BoardHandle } from '@/motion/board'
import { Scoreboard } from './scoreboard'
import { snapshotOf } from './testing'

// The motion as far as a reopening needs it: a Shutter that ends when the test says so.
const shutter = vi.hoisted(() => ({ done: () => {} }))
vi.mock('@/motion/use-motion', () => ({
  useMotion: () => ({
    BoardMotion: function BoardMotion({ ref }: { ref: Ref<BoardHandle> }) {
      useImperativeHandle(ref, () => ({
        capture: () => null as never,
        play: () => {},
        finish: () => {},
        finale: (_order, done) => done(),
      }))
      return null
    },
    Shutter: ({ onDone }: { onDone: () => void }) => {
      shutter.done = onDone
      return <div data-slab />
    },
  }),
}))

afterEach(cleanup)

const rows = { Dina: [145], Raka: [130] }

describe('a reopened match', () => {
  it('has its lanes over the last picture while the Shutter brings them back', () => {
    const ended = snapshotOf(rows, { status: 'ended' })
    const view = render(<Scoreboard snapshot={ended} />)

    view.rerender(<Scoreboard snapshot={snapshotOf(rows, {}, ended)} />)

    const board = screen.getByRole('main', { name: 'Scoreboard' })
    expect(board.querySelector('[data-final]')).not.toBeNull()
    expect(board.hasAttribute('data-reopening')).toBe(true)

    act(() => shutter.done())

    expect(board.querySelector('[data-final]')).toBeNull()
    expect(board.hasAttribute('data-reopening')).toBe(false)
  })
})
