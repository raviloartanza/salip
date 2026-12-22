// @vitest-environment jsdom
// Export, import, and the rest of what the menu and the top bar do with the match and the page.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The controls, without the motion: jsdom has none of the styles that it reads.
vi.mock('@/motion/use-motion', () => ({ useMotion: () => null }))

HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true
}
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false
}

/** Every file that the page handed to the browser to save. */
let saved: { name: string; blob: Blob }[]

beforeEach(() => {
  localStorage.clear()
  history.replaceState(null, '', '/')
  delete document.documentElement.dataset.theme
  vi.resetModules()
  saved = []
  const blobs = new Map<string, Blob>()
  URL.createObjectURL = (blob: Blob) => {
    const url = `blob:${blobs.size}`
    blobs.set(url, blob)
    return url
  }
  URL.revokeObjectURL = () => {}
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    saved.push({ name: this.download, blob: blobs.get(this.getAttribute('href')!)! })
  })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

async function open() {
  const { Application } = await import('./application')
  await act(async () => void render(<Application />))
}

const header = () => within(document.querySelector('header')!)
const menu = () => within(document.getElementById('menu')!)
const click = (element: HTMLElement, detail = 1) =>
  act(async () => {
    element.focus()
    fireEvent.click(element, { detail })
  })
/** The work that a press sets off runs once the answer to it has been painted. */
const painted = () => act(() => new Promise((done) => requestAnimationFrame(() => setTimeout(done))))
const press = async (element: HTMLElement, detail = 1) => {
  await click(element, detail)
  await painted()
}
const inMenu = (name: string) => menu().getByRole('button', { name, hidden: true })
const dialog = () => screen.getByRole('dialog', { name: /\?/ })
const inDialog = (name: string) => within(dialog()).getByRole('button', { name })
const nameField = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Match name' })
const rename = (value: string) =>
  act(async () => void fireEvent.change(nameField(), { target: { value } }))
const score = (player: string, round: number) =>
  screen.getByRole<HTMLInputElement>('textbox', { name: `${player}, round ${round}` })
const type = (input: HTMLInputElement, value: string) =>
  act(async () => {
    input.focus()
    fireEvent.change(input, { target: { value } })
  })
const stored = () => JSON.parse(localStorage.getItem('salip.match')!)
const message = () => document.querySelector('.message')

/** Choose a file in the chooser that Import CSV opens, and wait until it has been read. */
async function choose(content: string, name = 'match.csv') {
  const input = screen.getByTestId<HTMLInputElement>('import-file')
  const file = new File([content], name, { type: 'text/csv' })
  Object.defineProperty(input, 'files', { configurable: true, value: [file] })
  await act(async () => void fireEvent.change(input))
  await act(() => new Promise((done) => setTimeout(done, 20)))
}

const file = (status = 'Live', score = '7') =>
  [
    'Salip match,1',
    'Match name,Brought back',
    'Win rule,Lowest wins',
    `Status,${status}`,
    '',
    'Rank,Player,Round 1,Total',
    `1,Sari,${score},7`,
    '2,Tono,9,9',
  ].join('\n')

describe('Export CSV', () => {
  it('saves the match under its name and the date', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 22, 20) })
    await open()
    await rename('Friday final')
    await type(score('Player 2', 1), '9')

    await press(inMenu('Export CSV'))
    vi.useRealTimers()

    expect(saved.map((file) => file.name)).toEqual(['Friday final 2026-12-22.csv'])
    const text = await saved[0].blob.text()
    expect(text).toContain('Match name,Friday final\r\n')
    expect(text).toContain('1,Player 2,9,')
  })
})

describe('Import CSV', () => {
  it('asks before it replaces the match, offers an export, and then gives the match back', async () => {
    await open()
    await type(score('Player 1', 1), '3')

    await choose(file())

    expect(dialog().textContent).toContain(
      'Replace this match with "Brought back"? The scores of this one are lost.',
    )
    expect(document.activeElement?.textContent).toBe('Keep')
    // The export leaves the question standing.
    await click(inDialog('Export first'))
    expect(saved).toHaveLength(1)
    expect(dialog()).toBeTruthy()
    expect(stored().name).toBe('')

    await press(inDialog('Replace match'))

    expect(stored()).toMatchObject({ name: 'Brought back', winRule: 'lowest', roundCount: 1 })
    expect(score('Sari', 1).value).toBe('7')
    expect(score('Tono', 1).value).toBe('9')
  })

  it('keeps the match on Keep', async () => {
    await open()

    await choose(file())
    expect(dialog().textContent).toContain('The name and players of this one are lost.')
    await press(inDialog('Keep'))

    expect(localStorage.getItem('salip.match')).toBeNull()
  })

  it('brings an ended match back ended, with its last picture', async () => {
    await open()
    await choose(file('Ended'))
    await press(inDialog('Replace match'))

    expect(stored().status).toBe('ended')
    await press(header().getByRole('button', { name: 'Scoreboard' }))

    expect(screen.getByRole('list', { name: 'Champion' }).textContent).toContain('Sari')
    expect(screen.getByTestId('board-announcement').textContent).toBe('')
  })

  it('changes nothing for a file it cannot read, and says what is wrong and in which row', async () => {
    await open()
    await type(score('Player 1', 1), '3')

    await choose(file('Live', 'abc'))

    expect(screen.queryByRole('dialog', { name: /\?/ })).toBeNull()
    expect(message()!.textContent).toBe('Row 7: "abc" is not a score. Nothing was changed.')
    expect(stored().players[0].scores[0]).toBe(3)
  })

  it('takes the message of a failed import away when the next file reads well', async () => {
    await open()
    await choose('nonsense')
    expect(message()).not.toBeNull()

    await choose(file())

    expect(message()).toBeNull()
  })
})

describe('a new match', () => {
  it('offers an export first', async () => {
    await open()

    await press(inMenu('New match'))
    await click(inDialog('Export first'))

    expect(saved).toHaveLength(1)
    expect(dialog()).toBeTruthy()
  })

  it('leaves the focus on the match name when it was started by keyboard', async () => {
    await open()
    await type(score('Player 1', 1), '3')

    await press(inMenu('New match'), 0)
    await press(inDialog('Empty match'), 0)

    expect(document.activeElement).toBe(nameField())
  })

  it('opens no keyboard under a finger', async () => {
    await open()
    await type(score('Player 1', 1), '3')

    await press(inMenu('New match'))
    await press(inDialog('Empty match'))

    expect(document.activeElement).not.toBe(nameField())
  })
})

describe('a stored match that cannot be read', () => {
  const SENTENCE = 'Your last match could not be read, so a new one was started.'

  it('is said, until it is dismissed', async () => {
    localStorage.setItem('salip.match', '{"version":2}')

    await open()

    expect(message()!.textContent).toBe(SENTENCE)
    await click(within(message() as HTMLElement).getByRole('button', { name: 'Dismiss', hidden: true }))
    expect(message()).toBeNull()
  })

  it('comes back after the message of an import that was dismissed over it', async () => {
    localStorage.setItem('salip.match', 'null')
    await open()

    await choose('nonsense')
    const dismiss = () =>
      click(within(message() as HTMLElement).getByRole('button', { name: 'Dismiss', hidden: true }))
    await dismiss()

    expect(message()!.textContent).toBe(SENTENCE)
  })

  it('is not said on a first visit', async () => {
    await open()

    expect(message()).toBeNull()
  })
})

describe('the Safari note beside the export', () => {
  const NOTE = /Safari may delete the match after 7 days of use without a visit/

  const vendor = (name: string) =>
    Object.defineProperty(navigator, 'vendor', { configurable: true, get: () => name })

  it('is there in Safari', async () => {
    vendor('Apple Computer, Inc.')

    await open()

    expect(menu().getByText(NOTE)).toBeTruthy()
  })

  it('is not there elsewhere, nor in the application on the home screen', async () => {
    vendor('Google Inc.')
    await open()
    expect(menu().queryByText(NOTE)).toBeNull()

    cleanup()
    vi.resetModules()
    vendor('Apple Computer, Inc.')
    Object.defineProperty(navigator, 'standalone', { configurable: true, value: true })
    await open()

    expect(menu().queryByText(NOTE)).toBeNull()
    delete (navigator as { standalone?: boolean }).standalone
    vendor('Google Inc.')
  })
})

describe('the theme control in the menu', () => {
  it('shows the mode that is on, and changes it at once', async () => {
    await open()
    const choice = (name: string) => inMenu(name)
    const pressed = () =>
      ['Dark', 'Light', 'System'].filter((name) => choice(name).getAttribute('aria-pressed') === 'true')
    expect(pressed()).toEqual(['System'])

    await click(choice('Light'))

    expect(pressed()).toEqual(['Light'])
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(localStorage.getItem('salip.theme')).toBe('light')
  })
})

describe('fullscreen', () => {
  const bars = () => [document.querySelector('header')!, document.querySelector('footer')!]
  const hidden = () => bars().map((bar) => bar.classList.contains('hidden'))

  it('takes the bars away, from the top bar and from the menu, and Exit brings them back', async () => {
    await open()

    // jsdom has no Fullscreen API, as an iPhone has none: the clean view.
    await click(header().getByRole('button', { name: 'Fullscreen', hidden: false }))
    expect(hidden()).toEqual([true, true])
    await click(screen.getByRole('button', { name: 'Exit fullscreen' }))
    expect(hidden()).toEqual([false, false])

    await click(inMenu('Fullscreen'))
    expect(hidden()).toEqual([true, true])
  })

  it('takes the focus to Exit and gives it back, when it was opened by keyboard', async () => {
    await open()
    const button = header().getByRole('button', { name: 'Fullscreen' })

    await click(button, 0)
    const exit = screen.getByRole('button', { name: 'Exit fullscreen' })
    expect(document.activeElement).toBe(exit)

    await click(exit, 0)
    expect(document.activeElement).toBe(button)
  })

  it('shows Exit for 3 seconds, and again at a tap or a moving pointer', async () => {
    await open()
    vi.useFakeTimers()
    await click(header().getByRole('button', { name: 'Fullscreen' }))
    const exit = screen.getByRole('button', { name: 'Exit fullscreen' })
    const shown = () => exit.hasAttribute('data-shown')

    expect(shown()).toBe(true)
    await act(async () => void vi.advanceTimersByTime(3000))
    expect(shown()).toBe(false)

    await act(async () => void fireEvent.click(document.querySelector('.panels')!))
    expect(shown()).toBe(true)
    await act(async () => void vi.advanceTimersByTime(3000))
    await act(async () => void fireEvent.pointerMove(document.querySelector('.panels')!))
    expect(shown()).toBe(true)
    vi.useRealTimers()
  })
})
