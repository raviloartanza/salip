// @vitest-environment jsdom
// When the change of window is built, what sets its time, and when it is over. What it draws, the
// end-to-end tests see: jsdom lays nothing out and animates nothing.
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Board } from './pictures'
import { type Hand, type To, WindowMotion } from './windows'

const morph = vi.hoisted(() => ({
  duration: 800,
  at: 0,
  done: () => {},
  seek: vi.fn(),
  play: vi.fn(),
  remove: vi.fn(),
  time: () => morph.at,
  timeAt: (part: number) => part * 800,
  whenDone: (done: () => void) => void (morph.done = done),
}))
const built = vi.hoisted(() => vi.fn())
const finished = vi.hoisted(() => vi.fn())
const pictured = vi.hoisted(() => ({ players: 2 }))

vi.mock('./morph', () => ({
  drawMorph: (options: unknown) => {
    built(options)
    return () => {
      finished()
      return morph
    }
  },
}))
vi.mock('./pictures', () => ({
  standingsOf: () => ({ sides: { size: pictured.players }, backdrop: null }),
  boardOf: () => ({ sides: new Map(), flips: [] }),
}))
vi.mock('./tokens', () => ({ tokens: () => ({}) }))

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout'],
  })
  morph.at = 0
  pictured.players = 2
  vi.clearAllMocks()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  document.body.innerHTML = ''
})

const next = () => act(() => void vi.advanceTimersByTime(40))

function change({ to = 'table' as To, held = false, at = 0 } = {}) {
  const root = document.body.appendChild(document.createElement('div'))
  root.innerHTML = '<nav class="dock"><button>Table</button></nav><input />'
  const windows = { current: root }
  const hand = { current: { at } as Hand }
  const onDone = vi.fn()
  const element = (props: { to: To; held: boolean }) => (
    <WindowMotion windowsRef={windows} handRef={hand} onDone={onDone} {...props} />
  )
  const view = render(element({ to, held }))
  const ask = (props: { to: To; held: boolean }) => view.rerender(element(props))
  return { root, hand: hand.current, onDone, ask, view }
}

describe('a change of window', () => {
  it('keeps the coming window unseen until the stage stands, and runs from then on', () => {
    const { root } = change()
    expect(root.dataset.morph).toBe('preparing')
    expect(built).not.toHaveBeenCalled()

    next()

    expect(root.dataset.morph).toBe('playing')
    expect(built).toHaveBeenCalledWith(expect.objectContaining({ lying: true }))
    expect(root.querySelector('.morph')!.getAttribute('aria-hidden')).toBe('true')
    expect(morph.play).toHaveBeenCalledWith(true)
  })

  // Drawing the stage and setting it in motion are each about what a frame of a slow phone holds.
  it('draws the stage in one frame, and sets it going in the next', () => {
    const { root } = change()
    const frame = () => act(() => void vi.advanceTimersByTime(17))

    frame()

    expect(built).toHaveBeenCalled()
    expect(finished).not.toHaveBeenCalled()
    expect(root.dataset.morph).toBe('preparing')

    frame()

    expect(root.dataset.morph).toBe('playing')
  })

  it('takes away a stage that was drawn and never set going', () => {
    const { root, view } = change()
    act(() => void vi.advanceTimersByTime(17))

    view.unmount()
    next()

    expect(root.querySelector('.morph')).toBeNull()
    expect(finished).not.toHaveBeenCalled()
  })

  // After a round the board under the stage already shows what has settled.
  it('stands over a board that was redrawn before anything of it is painted', async () => {
    const root = document.body.appendChild(document.createElement('div'))
    const drawn = { sides: new Map(), flips: [] } as unknown as Board

    render(
      <WindowMotion
        windowsRef={{ current: root }}
        handRef={{ current: { at: 0 } }}
        to="scoreboard"
        held={false}
        board={drawn}
        onDone={() => {}}
      />,
    )
    await act(async () => {})

    expect(built).toHaveBeenCalledWith(expect.objectContaining({ board: drawn }))
    expect(root.dataset.morph).toBe('playing')
  })

  it('stands the rows up towards the Scoreboard', () => {
    change({ to: 'scoreboard' })

    next()

    expect(built).toHaveBeenCalledWith(expect.objectContaining({ lying: false }))
  })

  it('runs back from where it is when asked for the window it came from', () => {
    const { ask, onDone } = change()
    next()
    morph.at = 300

    ask({ to: 'scoreboard', held: false })

    expect(morph.play).toHaveBeenLastCalledWith(false)
    expect(built).toHaveBeenCalledTimes(1)
    expect(onDone).not.toHaveBeenCalled()
  })

  it('stands where the hand holds it, and follows the hand', () => {
    const { hand } = change({ held: true, at: 0.25 })
    next()

    expect(morph.seek).toHaveBeenLastCalledWith(200)
    expect(morph.play).not.toHaveBeenCalled()

    hand.at = 0.5
    act(() => hand.moved!())

    expect(morph.seek).toHaveBeenLastCalledWith(400)
  })

  it('goes on to the window it is let go towards', () => {
    const { ask } = change({ held: true, at: 0.6 })
    next()
    morph.at = 480

    ask({ to: 'table', held: false })

    expect(morph.play).toHaveBeenLastCalledWith(true)
  })

  it('is over at once where there is nowhere left to run', () => {
    const { ask, onDone } = change({ held: true })
    next()

    ask({ to: 'scoreboard', held: false })

    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('is over when it has run', () => {
    const { onDone } = change()
    next()

    act(() => morph.done())

    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['the window changes size', () => fireEvent.resize(window)],
    [
      'a key is pressed elsewhere than on the toggle',
      () => fireEvent.keyDown(document.querySelector('input')!),
    ],
    [
      'something else than the toggle is pressed',
      () => fireEvent.pointerDown(document.querySelector('input')!),
    ],
  ])('goes to its end when %s', (_, act_) => {
    const { onDone } = change()
    next()

    act(act_)

    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('is left running by a press on the toggle', () => {
    const { onDone, root } = change()
    next()

    fireEvent.pointerDown(root.querySelector('.dock button')!)

    expect(onDone).not.toHaveBeenCalled()
  })

  it('is over at once where there is nothing to turn', () => {
    pictured.players = 0
    const { onDone } = change()

    next()

    expect(onDone).toHaveBeenCalledTimes(1)
    expect(built).not.toHaveBeenCalled()
  })

  it('leaves nothing behind', () => {
    const { root, view } = change()
    next()

    view.unmount()

    expect(morph.remove).toHaveBeenCalled()
    expect(root.dataset.morph).toBeUndefined()
  })
})
