// @vitest-environment jsdom
// Export, import, and the rest of what the cards of the bar do with the match and the page.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The controls, without the motion: jsdom has none of the styles that it reads.
vi.mock('@/motion/use-motion', () => ({ useMotion: () => null }))

/** Every file that the page handed to the browser to save. */
let saved: { name: string; blob: Blob }[]

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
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

/** Opens the application, and goes on to the Table. */
async function open() {
  const { Application } = await import('./application')
  await act(async () => void render(<Application />))
  await click(screen.getByRole('button', { name: 'Table' }))
}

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
/** What a card holds, which is opened for it. */
async function card(name: 'Match' | 'Settings') {
  if (!screen.queryByRole('dialog', { name })) {
    await click(screen.getByRole('button', { name: (said) => said.startsWith(name) }))
  }
  return within(screen.getByRole('dialog', { name }))
}
const inMatch = async (name: string) => (await card('Match')).getByRole('button', { name })
const nameField = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Name of player 1' })
const score = (player: string, round: number) =>
  screen.getByRole<HTMLInputElement>('textbox', { name: `${player}, round ${round}` })
const type = (input: HTMLInputElement, value: string) =>
  act(async () => {
    input.focus()
    fireEvent.change(input, { target: { value } })
  })
const stored = () => JSON.parse(localStorage.getItem('salip.match')!)
const message = () => document.querySelector('.message:not([data-leaving])')
const inMessage = (name: string) =>
  within(message() as HTMLElement).getByRole('button', { name, hidden: true })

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
    'Win rule,Lowest wins',
    `Status,${status}`,
    '',
    'Rank,Player,Round 1,Total',
    `1,Sari,${score},7`,
    '2,Tono,9,9',
  ].join('\n')

describe('Export CSV', () => {
  it('saves the match under the name of the application and the date', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 22, 20) })
    await open()
    await type(score('Player 2', 1), '9')

    await press(await inMatch('Export CSV'))
    vi.useRealTimers()

    expect(saved.map((file) => file.name)).toEqual(['salip-2026-12-22.csv'])
    const text = await saved[0].blob.text()
    expect(text).toContain('Salip match,1\r\nWin rule,Highest wins\r\n')
    expect(text).toContain('1,Player 2,9,')
  })
})

describe('Import CSV', () => {
  it('replaces the match at once, and Undo gives the match back', async () => {
    await open()
    await type(score('Player 1', 1), '3')

    await choose(file())

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(stored()).toMatchObject({ winRule: 'lowest', roundCount: 1 })
    expect(score('Sari', 1).value).toBe('7')
    expect(score('Tono', 1).value).toBe('9')
    expect(message()!.textContent).toContain('The match in the file replaced this one.')

    await press(inMessage('Undo'))

    expect(stored().winRule).toBe('highest')
    expect(score('Player 1', 1).value).toBe('3')
  })

  it('brings an ended match back ended, with its last picture', async () => {
    await open()
    await choose(file('Ended'))

    expect(stored().status).toBe('ended')
    await press(screen.getByRole('button', { name: 'Scoreboard' }))

    expect(screen.getByRole('list', { name: 'Champion' }).textContent).toContain('Sari')
    expect(screen.getByTestId('board-announcement').textContent).toBe('')
  })

  it('changes nothing for a file it cannot read, and says what is wrong and in which row', async () => {
    await open()
    await type(score('Player 1', 1), '3')

    await choose(file('Live', 'abc'))

    expect(message()!.textContent).toBe('Row 6: "abc" is not a score. Nothing was changed.')
    expect(stored().players[0].scores[0]).toBe(3)
  })

  it('takes the message of a failed import away when the next file reads well', async () => {
    await open()
    await choose('nonsense')
    expect(message()).not.toBeNull()

    await choose(file())

    expect(message()!.textContent).toContain('The match in the file replaced this one.')
  })
})

describe('a new match', () => {
  it('leaves the focus on the first name of an empty match started by keyboard', async () => {
    await open()
    await type(score('Player 1', 1), '3')

    await press(await inMatch('Empty'), 0)

    expect(document.activeElement).toBe(nameField())
  })

  it('leaves it on the first score with the same players', async () => {
    await open()
    await type(score('Player 1', 1), '3')

    await press(await inMatch('Same players'), 0)

    expect(document.activeElement).toBe(score('Player 1', 1))
    expect(score('Player 1', 1).value).toBe('')
  })

  it('opens no keyboard under a finger', async () => {
    await open()
    await type(score('Player 1', 1), '3')

    await press(await inMatch('Empty'))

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

    expect((await card('Match')).getByText(NOTE)).toBeTruthy()
  })

  it('is not there elsewhere, nor in the application on the home screen', async () => {
    vendor('Google Inc.')
    await open()
    expect((await card('Match')).queryByText(NOTE)).toBeNull()

    cleanup()
    vi.resetModules()
    vendor('Apple Computer, Inc.')
    Object.defineProperty(navigator, 'standalone', { configurable: true, value: true })
    await open()

    expect((await card('Match')).queryByText(NOTE)).toBeNull()
    delete (navigator as { standalone?: boolean }).standalone
    vendor('Google Inc.')
  })
})

describe('the theme choice', () => {
  it('shows the mode that is on, and changes it at once', async () => {
    await open()
    const settings = await card('Settings')
    const choice = (name: string) => settings.getByRole<HTMLInputElement>('radio', { name })
    const chosen = () => ['Dark', 'Light'].filter((name) => choice(name).checked)
    expect(chosen()).toEqual(['Light'])

    await click(choice('Dark'))

    expect(chosen()).toEqual(['Dark'])
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem('salip.theme')).toBe('dark')
  })
})

describe('fullscreen', () => {
  const beside = (name: string) => () =>
    within(document.querySelector<HTMLElement>('.dock')!).queryByRole('button', { name })
  const enter = beside('Fullscreen')
  const exit = beside('Exit fullscreen')

  // jsdom has no Fullscreen API, as an iPhone has none: the clean view.
  it('is entered and left by one button beside the toggle, in both windows', async () => {
    await open()

    await click(enter()!)
    expect(enter()).toBeNull()

    await click(screen.getByRole('button', { name: 'Scoreboard' }))
    await click(exit()!)

    expect(exit()).toBeNull()
    expect(enter()).not.toBeNull()
  })

})
