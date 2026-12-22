// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { chooseTheme, followTheme, shownTheme } from './theme-mode'

beforeEach(() => {
  localStorage.clear()
  delete document.documentElement.dataset.theme
  document.head.innerHTML =
    '<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#120e0c">'
})
afterEach(() => vi.restoreAllMocks())

/** What the browser's bars are told beside what follows the system. */
const bars = () =>
  [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]:not([media])')].map(
    (meta) => meta.content,
  )

const elsewhere = (key: string | null, newValue: string | null) =>
  window.dispatchEvent(new StorageEvent('storage', { key, newValue }))

describe('choosing a theme mode', () => {
  it('applies it at once, to the bars too, and remembers it', () => {
    chooseTheme('dark')

    expect(shownTheme()).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem('salip.theme')).toBe('dark')
    expect(bars()).toEqual(['#120e0c'])
    // Before what follows the system, or the browser would not take it.
    expect(document.head.firstElementChild!.getAttribute('media')).toBeNull()

    chooseTheme('light')

    expect(shownTheme()).toBe('light')
    expect(bars()).toEqual(['#ebe7df'])
  })

  it('follows the system again, with nothing left stored', () => {
    chooseTheme('light')

    chooseTheme('system')

    expect(shownTheme()).toBe('system')
    expect(document.documentElement.dataset.theme).toBeUndefined()
    expect(localStorage.getItem('salip.theme')).toBeNull()
    expect(bars()).toEqual([])
  })

  it('applies it where the browser refuses to save', () => {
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
  it('applies here too, and the way back to the system with it', () => {
    const listener = vi.fn()
    const forget = followTheme(listener)

    elsewhere('salip.theme', 'dark')

    expect(shownTheme()).toBe('dark')
    expect(bars()).toEqual(['#120e0c'])
    expect(listener).toHaveBeenCalledOnce()

    elsewhere('salip.theme', null)

    expect(shownTheme()).toBe('system')
    expect(bars()).toEqual([])
    forget()
  })

  it('goes when the other tab clears everything, and ignores other keys', () => {
    const forget = followTheme(() => {})
    chooseTheme('dark')

    elsewhere('salip.match', 'light')
    expect(shownTheme()).toBe('dark')

    elsewhere(null, null)
    expect(shownTheme()).toBe('system')
    forget()
  })
})
