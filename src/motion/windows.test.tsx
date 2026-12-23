// @vitest-environment jsdom
// Which parts of the Table window enter on a change of window, and in what order. How they move,
// the end-to-end tests see.
import { act, cleanup, render } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BEATS } from './timing'
import { WindowMotion } from './windows'

afterEach(() => {
  cleanup()
  delete (Element.prototype as { animate?: unknown }).animate
  document.body.innerHTML = ''
})

async function change(panels: string) {
  const delays: [string, number][] = []
  Element.prototype.animate = vi.fn(function (this: Element, _, options) {
    const { delay } = options as KeyframeAnimationOptions
    if (this.id) delays.push([this.id, delay!])
    return { finished: new Promise<void>(() => {}), cancel() {} } as unknown as Animation
  })
  const windows = createRef<HTMLDivElement>()
  const host = document.body.appendChild(document.createElement('div'))
  host.innerHTML = `<div class="window">${panels}</div>`
  Object.assign(windows, { current: host })
  await act(async () => void render(<WindowMotion windows={windows} to="table" onDone={() => {}} />))
  return delays
}

const panel = (id: string, hidden = false) =>
  `<section data-panel id="${id}" ${hidden ? 'style="visibility: hidden"' : ''}></section>`

describe('the Table window that enters', () => {
  it('brings its panels one grid step after another', async () => {
    const delays = await change(panel('table') + panel('match') + panel('display'))

    expect(delays).toEqual([
      ['table', 0],
      ['match', BEATS.window * 1000],
      ['display', 2 * BEATS.window * 1000],
    ])
  })

  it('brings the one panel in view where there are tabs', async () => {
    const delays = await change(panel('table', true) + panel('match') + panel('display', true))

    expect(delays).toEqual([['match', 0]])
  })
})
