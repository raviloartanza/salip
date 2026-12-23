import { expect, type Page, test } from '@playwright/test'

/** On the touch sizes scores are entered with the score pad, on the laptop with the keyboard. */
export const isTouch = () => test.info().project.name !== 'laptop'

/** Bring a panel of the Table window into view: below the laptop's width it is behind a tab. */
export async function panel(page: Page, name: 'Table' | 'Match' | 'Display') {
  if (isTouch()) await page.getByRole('tab', { name, exact: true }).tap()
}

export const act = async (page: Page, role: 'button' | 'textbox' | 'radio', name: string) => {
  const target = page.getByRole(role, { name, exact: true })
  await (isTouch() ? target.tap() : target.click())
}

export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

export const pad = (page: Page) => page.getByRole('group', { name: 'Score pad' })

export const cell = (page: Page, player: string, round: number) =>
  page.getByRole('textbox', { name: `${player}, round ${round}`, exact: true })

/** Write a score into the score that is active. */
export async function write(page: Page, score: number) {
  if (!isTouch()) return page.keyboard.type(String(score))
  if (score < 0) await pad(page).getByRole('button', { name: 'Change sign' }).tap()
  for (const digit of String(Math.abs(score))) {
    await pad(page).getByRole('button', { name: digit, exact: true }).tap()
  }
}

export async function enter(page: Page, player: string, round: number, score: number) {
  await act(page, 'textbox', `${player}, round ${round}`)
  await write(page, score)
  await expect(cell(page, player, round)).toHaveValue(String(score))
  // The pad never takes the cursor out of the score.
  await expect(cell(page, player, round)).toBeFocused()
}

export async function leaveScores(page: Page) {
  if (isTouch()) await pad(page).getByRole('button', { name: 'Done' }).tap()
  else await page.getByRole('caption').evaluate(() => (document.activeElement as HTMLElement).blur())
}

/** The Table's rows as they stand: rank, name, total. */
export const rows = (page: Page) =>
  page.locator('tbody tr[data-player]').evaluateAll((all) =>
    all.map((row) => {
      const name = row.querySelector<HTMLInputElement>('[data-name]')!
      const rank = row.querySelector('[data-rank]')!.textContent!.match(/\d+/)?.[0] ?? '-'
      return `${rank} ${name.value || name.placeholder} ${row.querySelector('[data-total]')!.textContent}`
    }),
  )

/** The columns of a live Scoreboard, or those of the champions once the match has ended. */
export const columns = (page: Page) => page.locator('[data-columns] > [data-column]')

/** The columns as they stand, from the left: rank, name, total. */
export const standings = (page: Page) =>
  columns(page).evaluateAll((all) =>
    all.map((column) => {
      const text = (part: string) => column.querySelector(`[data-${part}]`)!.textContent!
      return `${text('rank').match(/\d+/)?.[0] ?? '-'} ${text('name')} ${text('total')}`
    }),
  )

/** The first view is over: the columns stand where they stay, their text in whole. */
export const risen = (page: Page) =>
  expect(page.locator('[data-columns][data-rise]')).toHaveCount(0)

/** The prerendered first visit takes no input until the application has taken its place. */
export async function ready(page: Page) {
  await expect(page.locator('[data-preview]')).toHaveCount(0)
  await risen(page)
}

export async function visit(page: Page, address = '/') {
  await page.goto(address)
  await ready(page)
}

/** The navbar leaves the Scoreboard. A movement of the pointer brings it back. */
export async function stir(page: Page) {
  await page.mouse.move(8, 8)
  await page.mouse.move(24, 24)
}

/** The change from one window to the other is over. */
export const switched = (page: Page) => expect(page.locator('[data-switching]')).toHaveCount(0)

export const board = (page: Page) => page.getByRole('main', { name: 'Scoreboard' })

/**
 * The finale has come to its end: it never takes 7 seconds, after the change of window. Until then
 * a key or a tap only goes to the last picture.
 */
export const played = (page: Page) =>
  expect(board(page)).not.toHaveAttribute('data-finale', /.*/, { timeout: 8000 })

export async function toWindow(page: Page, name: 'Scoreboard' | 'Table') {
  await stir(page)
  await act(page, 'button', name)
  await switched(page)
}

/**
 * To the Table window, with the Table panel in view. Until the match holds a score, "Enter scores"
 * stands in the navbar's place.
 */
export async function toTable(page: Page) {
  if (await button(page, 'Enter scores').isVisible()) await act(page, 'button', 'Enter scores')
  else await toWindow(page, 'Table')
  await panel(page, 'Table')
  await expect(page.getByRole('table')).toBeVisible()
}

export async function openTable(page: Page) {
  await visit(page)
  await toTable(page)
}

/** A stored match of these players, with their scores from round 1 on. */
export const storedMatch = (
  players: [name: string, ...scores: number[]][],
  { status = 'live', roundCount = 5 } = {},
) =>
  JSON.stringify({
    version: 1,
    winRule: 'highest',
    status,
    roundCount,
    players: players.map(([name, ...scores]) => ({
      id: name,
      name,
      scores: Array.from({ length: roundCount }, (_, round) => scores[round] ?? null),
    })),
  })

/** Open the page with this match stored, and keep what becomes of it over a reload. */
export const seed = (page: Page, ...match: Parameters<typeof storedMatch>) =>
  page.addInitScript((stored) => {
    if (!localStorage.getItem('salip.match')) localStorage.setItem('salip.match', stored)
  }, storedMatch(...match))

export function errorsOf(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type())) errors.push(message.text())
  })
  return errors
}

/** The names and totals that reach down to the navbar, or to whatever stands in its place. */
export const covered = (page: Page) =>
  page.evaluate(() => {
    const bar = document.querySelector('.bar, .bar-dock .main-button')!.getBoundingClientRect()
    // A name ends where its box does. Figures sit on the baseline, above the foot of their line.
    const foot = (part: Element) => {
      if (!part.hasAttribute('data-total')) return part.getBoundingClientRect().bottom
      const baseline = part.appendChild(document.createElement('span'))
      baseline.style.cssText = 'display:inline-block;height:0;vertical-align:baseline'
      const { top } = baseline.getBoundingClientRect()
      baseline.remove()
      return top
    }
    return [...document.querySelectorAll('.column [data-name], .column [data-total]')]
      .filter((part) => foot(part) > bar.top)
      .map((part) => part.textContent)
  })

/** The limits count by address, and every test of every size runs against the one server. */
export const address = () => ({
  'CF-Connecting-IP': `10.${crypto.getRandomValues(new Uint8Array(3)).join('.')}`,
})
