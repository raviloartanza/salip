// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renamePlayer } from '@/match/match'
import { fakeServer } from '@/share/testing'
import { createStore } from '@/store/store'
import { memoryStorage } from '@/store/testing'

let server: ReturnType<typeof fakeServer>
let written: (link: string) => Promise<void>

beforeEach(() => {
  localStorage.clear()
  server = fakeServer()
  vi.stubGlobal('fetch', server.fetch)
  written = async () => {}
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: (link: string) => written(link) },
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/**
 * The Table window as it loads: the one share of the page is made anew, as after a reload. `name` is
 * the first player's, by which the server's log knows what it was sent.
 */
async function open(name = 'Friday') {
  vi.resetModules()
  const { TableWindow } = await import('./table-window')
  let made = 0
  const store = createStore({ storage: memoryStorage(), channel: null, newId: () => `id${made++}` })
  store.change((match) => renamePlayer(match, 'id0', name))
  const say = vi.fn()
  const nothing = () => {}
  const view = render(
    <TableWindow
      store={store}
      shown
      coming={false}
      onRound={nothing}
      onNewMatch={nothing}
      onEnd={nothing}
      onReopen={nothing}
      onExport={nothing}
      onImport={nothing}
      say={say}
    />,
  )
  // A press that takes no focus, so that each test sees where the share itself puts it.
  const part = () => screen.getByRole('button', { name: /^Share/ })
  fireEvent.click(part())
  return { store, view, say, part }
}

const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name })
const press = (name: string) => {
  button(name).focus()
  fireEvent.click(button(name))
}
const card = () => within(screen.getByRole('dialog', { name: 'Share' }))
const state = (word: 'Live' | 'Reconnecting') =>
  vi.waitFor(() => expect(card().getByText(word)).toBeTruthy())
const offered = () => vi.waitFor(() => expect(button('Start sharing')).toBeTruthy())

describe('sharing from the Share card', () => {
  it('starts a share, and says there that it is live', async () => {
    await open()

    press('Start sharing')

    await state('Live')
    expect(server.log()).toEqual(['PUT Friday'])
  })

  it('moves the focus on to the copy button, and after a stop back to the start', async () => {
    await open()
    press('Start sharing')
    await state('Live')
    expect(document.activeElement).toBe(button('Copy link'))

    press('Stop sharing')

    await offered()
    expect(document.activeElement).toBe(button('Start sharing'))
  })

  it('takes no focus for a share that was running when the application loaded', async () => {
    const first = await open()
    press('Start sharing')
    await state('Live')
    first.view.unmount()

    await open()

    await state('Live')
    expect(document.activeElement).toBe(document.body)
    expect(server.requests.at(-1)!.key).toBe(server.requests[0].key)
  })

  it('sends what the Scoreboard shows, and no score before it settles', async () => {
    const { store } = await open()
    press('Start sharing')
    await state('Live')

    act(() => store.setScore('id0', 1, 5))
    expect(server.requests).toHaveLength(1)
    act(() => store.settle())

    await vi.waitFor(() => expect(server.requests).toHaveLength(2))
    expect(server.requests[1].body).toEqual(store.getState().snapshot)
  })

  it('stops the share at once', async () => {
    await open()
    press('Start sharing')
    await state('Live')

    press('Stop sharing')

    await offered()
    expect(server.log()).toEqual(['PUT Friday', 'DELETE'])
  })

  it('announces what becomes of the share, also with its card closed', async () => {
    await open()
    const spoken = () => screen.getByTestId('share-announcement').textContent
    await offered()
    expect(spoken()).toBe('')

    press('Start sharing')
    await state('Live')
    expect(spoken()).toBe('Sharing is live.')

    act(() => void window.dispatchEvent(new Event('offline')))
    expect(spoken()).toBe('Sharing is reconnecting.')
    act(() => void window.dispatchEvent(new Event('online')))
    await state('Live')

    press('Stop sharing')
    await offered()
    expect(spoken()).toBe('Sharing stopped.')
  })

  it('says on its part of the bar how it stands', async () => {
    const { part } = await open()
    expect(part().textContent).toContain('Off')

    press('Start sharing')
    await state('Live')

    expect(part().textContent).toContain('Live')
    act(() => void window.dispatchEvent(new Event('offline')))
    expect(part().textContent).toContain('Reconnecting')
  })

  it('says that the link was copied, or why it was not', async () => {
    const link = vi.fn()
    written = async (text) => link(text)
    const { say } = await open()
    press('Start sharing')
    await state('Live')

    press('Copy link')
    await vi.waitFor(() => expect(say).toHaveBeenLastCalledWith({ text: 'Link copied.' }))
    expect(link).toHaveBeenCalledExactlyOnceWith(
      expect.stringMatching(/^http:\/\/localhost:\d+\/s\/\w{5}-\w{5}$/),
    )

    written = async () => {
      throw new Error('refused')
    }
    press('Copy link')
    await vi.waitFor(() =>
      expect(say).toHaveBeenLastCalledWith({
        text: 'The link could not be copied. Select it and copy it by hand.',
        failed: true,
      }),
    )
  })
})
