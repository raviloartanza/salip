// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { chooseTheme, followTheme, shownTheme } from './theme-mode'

beforeEach(() => {
  localStorage.clear()
  delete document.documentElement.dataset.theme
  // What the server sends: the light mode, in which the page is drawn.
  document.head.innerHTML = '<meta name="theme-color" content="#ebe7df">'
})
afterEach(() => vi.restoreAllMocks())

/** What the browser's bars are told: it takes the first of the tags. */
const bars = () =>
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content

const elsewhere = (key: string | null, newValue: string | null) =>
  window.dispatchEvent(new StorageEvent('storage', { key, newValue }))

describe('the theme mode', () => {
  it('is light before anything was chosen, whatever the device prefers', () => {
    expect(shownTheme()).toBe('light')
  })

  it('is applied at once when chosen, to the bars too, and remembered', () => {
    chooseTheme('dark')

    expect(shownTheme()).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem('salip.theme')).toBe('dark')
    expect(bars()).toBe('#120e0c')

    chooseTheme('light')

    expect(shownTheme()).toBe('light')
    expect(localStorage.getItem('salip.theme')).toBe('light')
    expect(bars()).toBe('#ebe7df')
  })

  it('applies where the browser refuses to save', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })

    chooseTheme('dark')

    expect(shownTheme()).toBe('dark')
  })

  it('tells whoever follows', () => {
    const listener = vi.fn()
    const forget = followTheme(listener)

    chooseTheme('dark')

    expect(listener).toHaveBeenCalledOnce()
    forget()
    chooseTheme('light')
    expect(listener).toHaveBeenCalledOnce()
  })
})

describe('a theme mode chosen in another tab', () => {
  it('applies here too', () => {
    const listener = vi.fn()
    const forget = followTheme(listener)

    elsewhere('salip.theme', 'dark')

    expect(shownTheme()).toBe('dark')
    expect(bars()).toBe('#120e0c')
    expect(listener).toHaveBeenCalledOnce()

    elsewhere('salip.theme', 'light')

    expect(shownTheme()).toBe('light')
    forget()
  })

  // A value that an earlier version stored counts as light.
  it.each(['system', null])('is light when %j is what is stored', (value) => {
    const forget = followTheme(() => {})
    chooseTheme('dark')

    elsewhere('salip.theme', value)

    expect(shownTheme()).toBe('light')
    forget()
  })

  it('is light when the other tab clears everything, and ignores other keys', () => {
    const forget = followTheme(() => {})
    chooseTheme('dark')

    elsewhere('salip.match', 'light')
    expect(shownTheme()).toBe('dark')

    elsewhere(null, null)
    expect(shownTheme()).toBe('light')
    forget()
  })
})
