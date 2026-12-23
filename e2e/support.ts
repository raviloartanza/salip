import { expect, type Locator, type Page, test } from '@playwright/test'

/** On the touch sizes scores are entered with the score pad, on the laptop with the keyboard. */
export const isTouch = () => test.info().project.name !== 'laptop'

export const isPhone = () => test.info().project.name === 'phone'

export const press = (target: Locator) => (isTouch() ? target.tap() : target.click())

export const act = async (
  page: Page,
  role: 'button' | 'textbox' | 'radio' | 'switch',
  name: string,
) => press(page.getByRole(role, { name, exact: true }))

export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

export type Part = 'Match' | 'Share' | 'Settings'

const PARTS: Record<Part, RegExp> = {
  Match: /^Match /,
  Share: /^Share /,
  Settings: /^Settings /,
}

/** A part of the bar: its name, and the value it shows. */
export const part = (page: Page, name: Part) => page.getByRole('button', { name: PARTS[name] })

export const card = (page: Page, name: Part) => page.getByRole('dialog', { name, exact: true })

/** Open a part's card, unless it is open. */
export async function openCard(page: Page, name: Part) {
  if ((await part(page, name).getAttribute('aria-expanded')) !== 'true') {
    await press(part(page, name))
  }
  await expect(card(page, name)).toBeVisible()
}

export async function closeCard(page: Page, name: Part) {
  await press(part(page, name))
  await expect(card(page, name)).toHaveCount(0)
}

/** Open a part's card and press one of its controls. */
export async function inCard(
  page: Page,
  name: Part,
  role: 'button' | 'radio' | 'switch',
  control: string,
) {
  await openCard(page, name)
  await press(card(page, name).getByRole(role, { name: control, exact: true }))
}

/** The card that asks before the match is ended. */
export const ending = (page: Page) => page.getByRole('dialog', { name: 'End match', exact: true })

/** End the match from the main button. */
export async function endMatch(page: Page) {
  await act(page, 'button', 'End match')
  await press(ending(page).getByRole('button', { name: 'End match', exact: true }))
}

/** The message at the foot of the page, and what it offers. */
export const message = (page: Page) => page.locator('.message')

export const undo = (page: Page) =>
  press(message(page).getByRole('button', { name: 'Undo', exact: true }))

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

/** The blocks of a live Scoreboard, or those of the champions once the match has ended. */
export const blocks = (page: Page) => page.locator('[data-blocks] > [data-block]')

/** The blocks as they stand, from the left: rank, name, total. */
export const standings = (page: Page) =>
  blocks(page).evaluateAll((all) =>
    all.map((block) => {
      const text = (part: string) => block.querySelector(`[data-${part}]`)!.textContent!
      return `${text('rank').match(/\d+/)?.[0] ?? '-'} ${text('name')} ${text('total')}`
    }),
  )

/** The first view is over: the blocks stand where they stay, their text in whole. */
export const risen = (page: Page) =>
  expect(page.locator('[data-blocks][data-rise]')).toHaveCount(0)

/** The prerendered first visit takes no input until the application has taken its place. */
export async function ready(page: Page) {
  await expect(page.locator('[data-preview]')).toHaveCount(0)
  await risen(page)
}

export async function visit(page: Page, address = '/') {
  await page.goto(address)
  await ready(page)
}

/** The toggle draws together on the Scoreboard. A movement of the pointer opens it again. */
export async function stir(page: Page) {
  await page.mouse.move(8, 8)
  await page.mouse.move(24, 24)
}

export const toggle = (page: Page) => page.getByRole('navigation', { name: 'Windows' })

/** The block at the bottom centre, which holds the toggle, or what stands for it on a shared page. */
export const dock = (page: Page) => page.locator('.dock')

/** Whether it has drawn together into the logo alone. */
export const drawnTogether = (page: Page, together: boolean) =>
  together
    ? expect(dock(page)).toHaveAttribute('data-rest', /.*/, { timeout: 8000 })
    : expect(dock(page)).not.toHaveAttribute('data-rest')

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

export async function toTable(page: Page) {
  await toWindow(page, 'Table')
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

/**
 * Keep the Table after a round, for the tests that write over more than one round or look at the
 * settle there.
 */
export const stay = (page: Page) =>
  page.addInitScript(() => localStorage.setItem('salip.after-round', 'off'))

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

/** The ranks, names, and totals that reach down to the toggle, or to what stands for it. */
export const covered = (page: Page) =>
  page.evaluate(() => {
    const { top } = document.querySelector('.dock-block')!.getBoundingClientRect()
    return [...document.querySelectorAll('.block [data-rank], .block [data-name], .block [data-total]')]
      .filter((part) => !part.matches('.sr-only') && part.getBoundingClientRect().bottom > top)
      .map((part) => part.textContent)
  })

/** The limits count by address, and every test of every size runs against the one server. */
export const address = () => ({
  'CF-Connecting-IP': `10.${crypto.getRandomValues(new Uint8Array(3)).join('.')}`,
})
