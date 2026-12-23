// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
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
 * The application as it loads: the one share of the page is made anew, as after a reload. `name` is
 * the first player's, by which the server's log knows what it was sent.
 */
async function open({ preview = false, name = 'Friday' } = {}) {
  vi.resetModules()
  const { ShareControl } = await import('./share-control')
  let made = 0
  const store = createStore({ storage: memoryStorage(), channel: null, newId: () => `id${made++}` })
  store.change((match) => renamePlayer(match, 'id0', name))
  const view = render(<ShareControl store={store} preview={preview} />)
  return { store, view }
}

// What is in the panel is hidden to jsdom, which cannot open a popover.
const press = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name, hidden: true }))

const control = (name: string) =>
  vi.waitFor(() => expect(screen.getByRole('button', { name })).toBeTruthy())

const said = () =>
  screen.getAllByRole('status', { hidden: true }).map((found) => found.textContent)

describe('the Share control', () => {
  it('starts a share, and says itself that it is live', async () => {
    await open()
    await control('Share')

    press('Start sharing')

    await control('Share: live')
    expect(screen.getByRole('button', { name: 'Share: live' }).textContent).toBe('Live')
    expect(server.log()).toEqual(['PUT Friday'])
  })

  it('sends what the Scoreboard shows, and no score before it settles', async () => {
    const { store } = await open()
    press('Start sharing')
    await control('Share: live')

    act(() => store.setScore('id0', 1, 5))
    expect(server.requests).toHaveLength(1)
    act(() => store.settle())

    await vi.waitFor(() => expect(server.requests).toHaveLength(2))
    expect(server.requests[1].body).toEqual(store.getState().snapshot)
  })

  it('takes a running share up again when the application loads', async () => {
    const first = await open()
    press('Start sharing')
    await control('Share: live')
    first.view.unmount()

    await open({ name: 'Friday' })

    await control('Share: live')
    expect(server.requests.at(-1)!.key).toBe(server.requests[0].key)
  })

  it('sends nothing of the first visit that stands in until the match is there', async () => {
    const first = await open()
    press('Start sharing')
    await control('Share: live')
    first.view.unmount()

    await open({ preview: true, name: '' })
    await control('Share: live')

    expect(server.log().every((request) => request === 'PUT Friday')).toBe(true)
  })

  it('stops the share at once', async () => {
    await open()
    press('Start sharing')
    await control('Share: live')

    press('Stop sharing')

    await control('Share')
    expect(server.log()).toEqual(['PUT Friday', 'DELETE'])
  })

  it('announces what becomes of the share, also with the panel closed', async () => {
    await open()
    const spoken = () => screen.getByTestId('share-announcement').textContent
    await control('Share')
    expect(spoken()).toBe('')

    press('Start sharing')
    await control('Share: live')
    expect(spoken()).toBe('Sharing is live.')

    act(() => void window.dispatchEvent(new Event('offline')))
    expect(spoken()).toBe('Sharing is reconnecting.')
    act(() => void window.dispatchEvent(new Event('online')))
    await control('Share: live')

    press('Stop sharing')
    await control('Share')
    expect(spoken()).toBe('Sharing stopped.')
  })

  it('says that the link was copied, or why it was not', async () => {
    const link = vi.fn()
    written = async (text) => link(text)
    await open()
    press('Start sharing')
    await control('Share: live')

    press('Copy link')
    await vi.waitFor(() => expect(said()).toContain('Link copied.'))
    expect(link).toHaveBeenCalledExactlyOnceWith(
      expect.stringMatching(/^http:\/\/localhost:\d+\/s\/\w{5}-\w{5}$/),
    )

    written = async () => {
      throw new Error('refused')
    }
    press('Copy link')
    await vi.waitFor(() =>
      expect(said()).toContain('The link could not be copied. Select it and copy it by hand.'),
    )
  })
})
