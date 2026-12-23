// @vitest-environment jsdom
// The three panels of the Table window: what each holds, and the tabs of the narrow layout.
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

/** Below the laptop's width, where one panel is in view. */
let narrow = false
beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.resetModules()
  narrow = false
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: narrow && query.includes('width'),
    addEventListener() {},
    removeEventListener() {},
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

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
const painted = () => act(() => new Promise((done) => requestAnimationFrame(() => setTimeout(done))))
const panel = (name: 'table' | 'match' | 'display') =>
  within(document.getElementById(`panel-${name}`)!)
const score = (player: string, round: number) =>
  screen.getByRole<HTMLInputElement>('textbox', { name: `${player}, round ${round}` })
const type = (input: HTMLInputElement, value: string) =>
  act(async () => {
    input.focus()
    fireEvent.change(input, { target: { value } })
  })
const titles = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
const selected = () =>
  [...document.querySelectorAll('[data-panel][data-selected]')].map((found) => found.id)
/** The main buttons of a panel, by what they say. */
const mains = (name: 'table' | 'match' | 'display') =>
  [...document.querySelectorAll(`#panel-${name} .main-button`)].map((found) => found.textContent)

describe('the Table window', () => {
  it('has three panels, and neither the old header nor its menu', async () => {
    await open()

    expect(titles()).toEqual(['Table', 'Match', 'Display'])
    for (const id of ['table', 'match', 'display']) {
      expect(document.getElementById(`panel-${id}`)!.closest('main'), id).not.toBeNull()
    }
    expect(document.querySelector('header, #menu')).toBeNull()
    expect(screen.queryByRole('button', { name: /^(Menu|Share|Close)$/ })).toBeNull()
  })

  it('has the players and scores in the Table panel', async () => {
    await open()
    const table = panel('table')

    expect(table.getByRole('textbox', { name: 'Name of player 1' })).toBeTruthy()
    expect(table.getByRole('textbox', { name: 'Player 1, round 10' })).toBeTruthy()
    expect(table.getByRole('button', { name: 'Add player' })).toBeTruthy()
    expect(table.queryByRole('textbox', { name: 'Number of rounds' })).toBeNull()
    expect(table.queryByRole('button', { name: 'Add round' })).toBeNull()
    expect(table.getByText('Name your players, then enter round 1.')).toBeTruthy()
  })

  it('has everything about the match in the Match panel', async () => {
    await open()
    const match = panel('match')

    expect(match.getByRole('radio', { name: 'Highest wins' })).toBeTruthy()
    expect(match.getByRole('radio', { name: 'Lowest wins' })).toBeTruthy()
    expect(match.getByRole('textbox', { name: 'Number of rounds' })).toBeTruthy()
    for (const name of ['End match', 'New match', 'Export CSV', 'Import CSV']) {
      expect(match.getByRole('button', { name }), name).toBeTruthy()
      expect(screen.getAllByRole('button', { name }), name).toHaveLength(1)
    }
    expect(mains('match')).toEqual(['End match'])
  })

  it('has the theme, fullscreen, sharing, and the way to report a problem in the Display panel', async () => {
    await open()
    const display = panel('display')

    for (const name of ['Dark', 'Light']) {
      expect(display.getByRole('radio', { name }), name).toBeTruthy()
    }
    expect(screen.queryByRole('radio', { name: 'System' })).toBeNull()
    expect(display.getByRole('button', { name: 'Fullscreen' })).toBeTruthy()
    expect(display.getByRole('button', { name: 'Start sharing' })).toBeTruthy()
    // That one, and the one beside the toggle.
    expect(screen.getAllByRole('button', { name: 'Fullscreen' })).toHaveLength(2)
    expect(mains('display')).toEqual(['Start sharing'])

    const report = display.getByRole('link', {
      name: 'Report a problem, opens beside Salip',
    })
    expect(report.getAttribute('href')).toBe('https://piloo.site/#contacts')
    expect(report.getAttribute('target')).toBe('_blank')
    expect(report.getAttribute('rel')).toBe('noopener noreferrer')
  })

  it('gives the main button to what comes next once the match has ended', async () => {
    await open()
    await type(score('Player 1', 1), '4')
    await click(panel('match').getByRole('button', { name: 'End match' }))
    await click(within(screen.getByRole('dialog')).getByRole('button', { name: 'End match' }))
    await painted()
    await click(screen.getByRole('button', { name: 'Table' }))

    expect(mains('match')).toEqual(['New match'])
    expect(panel('match').getByRole('button', { name: 'Reopen' })).toBeTruthy()
    expect(screen.getByText('The match has ended. Scores are locked.')).toBeTruthy()
    expect(
      panel('match').getByRole('textbox', { name: 'Number of rounds' }).matches(':disabled'),
    ).toBe(true)
  })

  it('changes the rounds from the stepper, and asks before scores are lost', async () => {
    await open()
    await type(score('Player 1', 10), '4')

    await click(panel('match').getByRole('button', { name: 'More rounds' }))
    expect(screen.getByRole('textbox', { name: 'Player 1, round 11' })).toBeTruthy()

    await click(panel('match').getByRole('button', { name: 'Fewer rounds' }))
    await click(panel('match').getByRole('button', { name: 'Fewer rounds' }))

    const dialog = within(screen.getByRole('dialog'))
    expect(dialog.getByText('Remove round 10 and 1 score?')).toBeTruthy()
    await click(dialog.getByRole('button', { name: 'Remove round 10' }))
    expect(screen.queryByRole('textbox', { name: 'Player 1, round 10' })).toBeNull()
  })
})

describe('the tabs of the narrow layout', () => {
  beforeEach(() => {
    narrow = true
  })
  const tab = (name: string) => screen.getByRole('tab', { name })

  it('open one panel at a time, the Table panel first', async () => {
    await open()
    expect(selected()).toEqual(['panel-table'])
    expect(screen.getAllByRole('tabpanel', { hidden: true })).toHaveLength(3)

    await click(tab('Match'))

    expect(selected()).toEqual(['panel-match'])
    expect(tab('Match').getAttribute('aria-selected')).toBe('true')
  })

  it('keep what was done in a panel, and settle the scores that are left', async () => {
    await open()
    await type(score('Player 2', 1), '9')

    await click(tab('Display'))

    expect(document.querySelector('#panel-table [data-total]')!.textContent).toBe('9')
    await click(tab('Table'))
    expect(score('Player 2', 1).value).toBe('9')
  })

  it('settle also where a press gives a tab no focus, as on an iPhone', async () => {
    await open()
    await type(score('Player 2', 1), '9')

    await act(async () => void fireEvent.click(tab('Match')))

    expect(document.activeElement).not.toBe(score('Player 2', 1))
    expect(document.querySelector('#panel-table [data-total]')!.textContent).toBe('9')
  })

  it('come to the Table panel when what follows is there', async () => {
    await open()
    await click(tab('Match'))
    await click(panel('match').getByRole('button', { name: 'New match' }), 0)
    await click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Empty match' }), 0)
    await painted()

    expect(selected()).toEqual(['panel-table'])
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Name of player 1' }))
  })
})
