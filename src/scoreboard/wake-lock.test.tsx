// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useWakeLock } from './wake-lock'

let visibility: DocumentVisibilityState

beforeEach(() => {
  visibility = 'visible'
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  delete (navigator as { wakeLock?: unknown }).wakeLock
})

/** A device that hands out locks, and takes each one back when the page is hidden. */
function device(request?: () => Promise<unknown>) {
  const locks: { released: boolean; release: ReturnType<typeof vi.fn> }[] = []
  const ask = vi.fn(
    request ??
      (async () => {
        const lock = {
          released: false,
          release: vi.fn(async () => void (lock.released = true)),
        }
        locks.push(lock)
        return lock
      }),
  )
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: ask } })
  return { ask, locks }
}

const settle = () => act(async () => {})
const turn = async (state: DocumentVisibilityState, locks: { released: boolean }[] = []) => {
  visibility = state
  if (state === 'hidden') locks.forEach((lock) => (lock.released = true))
  await act(async () => void document.dispatchEvent(new Event('visibilitychange')))
}

describe('the screen while a Scoreboard is in view', () => {
  it('is asked to stay awake, and let go when the view goes', async () => {
    const { ask, locks } = device()

    const view = renderHook(() => useWakeLock())
    await settle()

    expect(ask).toHaveBeenCalledExactlyOnceWith('screen')
    view.unmount()
    expect(locks[0].release).toHaveBeenCalledOnce()
  })

  it('is asked again when the page becomes visible again', async () => {
    const { ask, locks } = device()
    renderHook(() => useWakeLock())
    await settle()

    await turn('hidden', locks)
    expect(ask).toHaveBeenCalledTimes(1)
    await turn('visible')

    expect(ask).toHaveBeenCalledTimes(2)
  })

  it('is not asked while the lock is still held', async () => {
    const { ask } = device()
    renderHook(() => useWakeLock())
    await settle()

    await turn('visible')

    expect(ask).toHaveBeenCalledTimes(1)
  })

  it('is not asked before the page is visible', async () => {
    visibility = 'hidden'
    const { ask } = device()

    renderHook(() => useWakeLock())
    await settle()
    expect(ask).not.toHaveBeenCalled()

    await turn('visible')
    expect(ask).toHaveBeenCalledOnce()
  })

  it('lets go of a lock that arrives after the view has gone', async () => {
    const release = vi.fn(async () => {})
    let give: (lock: unknown) => void = () => {}
    device(() => new Promise((resolve) => (give = resolve)))
    const view = renderHook(() => useWakeLock())

    view.unmount()
    await act(async () => give({ released: false, release }))

    expect(release).toHaveBeenCalledOnce()
  })

  it('says nothing where the device refuses, and asks again later', async () => {
    const { ask } = device(async () => {
      throw new DOMException('Low battery', 'NotAllowedError')
    })

    renderHook(() => useWakeLock())
    await settle()
    await turn('visible')

    expect(ask).toHaveBeenCalledTimes(2)
  })

  it('does nothing in a browser without it', () => {
    expect(() => renderHook(() => useWakeLock()).unmount()).not.toThrow()
  })
})
