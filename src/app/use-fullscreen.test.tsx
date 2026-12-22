// @vitest-environment jsdom
import { act, cleanup, fireEvent, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useFullscreen } from './use-fullscreen'

/** jsdom has no Fullscreen API at all, as an iPhone's browser has none. */
function browser(
  properties: { document?: Record<string, unknown>; root?: Record<string, unknown> } = {},
) {
  const added: [object, string][] = []
  const give = (target: object, values: Record<string, unknown> = {}) => {
    for (const [name, value] of Object.entries(values)) {
      Object.defineProperty(target, name, { configurable: true, writable: true, value })
      added.push([target, name])
    }
  }
  give(document, properties.document)
  give(document.documentElement, properties.root)
  cleanups.push(() => added.forEach(([target, name]) => delete (target as never)[name]))
  return give
}

const cleanups: (() => void)[] = []
afterEach(() => {
  cleanup()
  cleanups.splice(0).forEach((undo) => undo())
  document.body.innerHTML = ''
})

const open = () => renderHook(() => useFullscreen()).result
const changed = (type = 'fullscreenchange') => act(() => void document.dispatchEvent(new Event(type)))

describe('where the browser offers fullscreen', () => {
  function offering() {
    const request = vi.fn(async () => {})
    const exit = vi.fn(async () => {})
    const give = browser({
      document: { fullscreenEnabled: true, fullscreenElement: null, exitFullscreen: exit },
      root: { requestFullscreen: request },
    })
    const reach = (on: boolean) => {
      give(document, { fullscreenElement: on ? document.documentElement : null })
      changed()
    }
    return { request, exit, reach }
  }

  it('asks it for the whole page, and follows what it does', async () => {
    const { request, exit, reach } = offering()
    const full = open()

    await act(async () => full.current.enter())

    expect(request).toHaveBeenCalledOnce()
    expect(request.mock.contexts[0]).toBe(document.documentElement)
    expect(full.current.on).toBe(false)
    reach(true)
    expect(full.current).toMatchObject({ on: true, entering: true })

    act(() => full.current.entered())
    expect(full.current).toMatchObject({ on: true, entering: false })

    act(() => full.current.exit())
    expect(exit).toHaveBeenCalledOnce()
    // Left by the browser's own control, or by Escape.
    reach(false)
    expect(full.current).toMatchObject({ on: false, entering: false })
  })

  it('opens the clean view when the request is turned down', async () => {
    browser({
      document: { fullscreenEnabled: true },
      root: { requestFullscreen: vi.fn(() => Promise.reject(new Error('Permissions'))) },
    })
    const full = open()

    await act(async () => full.current.enter())

    expect(full.current).toMatchObject({ on: true, entering: true })
  })

  it('takes the prefixed API of an older iPad', async () => {
    const request = vi.fn()
    const give = browser({
      document: { webkitFullscreenEnabled: true, webkitFullscreenElement: null },
      root: { webkitRequestFullscreen: request },
    })
    const full = open()

    await act(async () => full.current.enter())
    give(document, { webkitFullscreenElement: document.documentElement })
    changed('webkitfullscreenchange')

    expect(request).toHaveBeenCalledOnce()
    expect(full.current.on).toBe(true)
  })
})

describe('where it offers none', () => {
  it.each([
    ['has no such API', {}],
    ['has it switched off', { document: { fullscreenEnabled: false }, root: { requestFullscreen: vi.fn() } }],
  ])('opens the clean view in a browser that %s', (_, properties) => {
    browser(properties)
    const full = open()

    act(() => full.current.enter())

    expect(full.current).toMatchObject({ on: true, entering: true })
    act(() => full.current.exit())
    expect(full.current).toMatchObject({ on: false, entering: false })
  })

  it('leaves the clean view on Escape', () => {
    const full = open()
    act(() => full.current.enter())

    act(() => void fireEvent.keyDown(document.body, { key: 'Escape' }))

    expect(full.current.on).toBe(false)
  })

  it('leaves Escape to a field, which takes its edit back, and to a dialog', () => {
    document.body.innerHTML = '<input><dialog open><button>Keep</button></dialog>'
    const full = open()
    act(() => full.current.enter())

    act(() => void fireEvent.keyDown(document.querySelector('input')!, { key: 'Escape' }))
    act(() => void fireEvent.keyDown(document.querySelector('button')!, { key: 'Escape' }))

    expect(full.current.on).toBe(true)
  })
})
