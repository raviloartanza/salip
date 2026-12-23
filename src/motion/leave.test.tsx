// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useLeaving } from './leave'

let ends: (() => void)[] = []
beforeEach(() => {
  ends = []
  Element.prototype.getAnimations = () =>
    [{ finished: new Promise<void>((done) => ends.push(done)) }] as unknown as Animation[]
})
afterEach(() => {
  cleanup()
  delete (Element.prototype as { getAnimations?: unknown }).getAnimations
})

function Kept({ value }: { value: string | null }) {
  const element = useRef<HTMLParagraphElement>(null)
  const { shown, leaving } = useLeaving(value, element)
  return shown === null ? null : (
    <p ref={element} data-leaving={leaving || undefined}>
      {shown}
    </p>
  )
}

describe('what leaves', () => {
  it('stays until it has been played out', async () => {
    const view = render(<Kept value="one" />)

    view.rerender(<Kept value={null} />)

    expect(view.container.textContent).toBe('one')
    expect(view.container.querySelector('[data-leaving]')).not.toBeNull()

    await act(async () => ends.forEach((end) => end()))

    expect(view.container.textContent).toBe('')
  })

  it('gives way at once to what comes next', () => {
    const view = render(<Kept value="one" />)
    view.rerender(<Kept value={null} />)

    view.rerender(<Kept value="two" />)

    expect(view.container.textContent).toBe('two')
    expect(view.container.querySelector('[data-leaving]')).toBeNull()
  })

  it('goes at once where nothing plays', async () => {
    Element.prototype.getAnimations = () => []
    const view = render(<Kept value="one" />)

    await act(async () => void view.rerender(<Kept value={null} />))

    expect(view.container.textContent).toBe('')
  })
})
