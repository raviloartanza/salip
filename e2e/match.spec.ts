import { expect, type Page, test } from '@playwright/test'
import {
  act,
  cell,
  enter,
  errorsOf,
  isTouch,
  leaveScores,
  pad,
  ready,
  visit,
  write,
} from './support'

/** The rows as they stand: rank, name, total. */
const rows = (page: Page) =>
  page.locator('tbody tr[data-player]').evaluateAll((all) =>
    all.map((row) => {
      const name = row.querySelector<HTMLInputElement>('[data-name]')!
      const rank = row.querySelector('[data-rank]')!.textContent!.match(/\d+/)?.[0] ?? '-'
      return `${rank} ${name.value || name.placeholder} ${row.querySelector('[data-total]')!.textContent}`
    }),
  )

test('a first visit opens an empty match and points to the next step', async ({ page }) => {
  const errors = errorsOf(page)

  await visit(page)

  await expect(page.getByRole('textbox', { name: 'Match name' })).toBeFocused()
  await expect(page.getByRole('textbox', { name: 'Match name' })).toHaveAttribute(
    'placeholder',
    'Untitled match',
  )
  expect(await rows(page)).toEqual(['- Player 1 0', '- Player 2 0'])
  await expect(page.getByText('Name the match and players, then enter round 1.')).toBeVisible()
  await expect(pad(page)).toBeHidden()
  expect(errors).toEqual([])
})

test('keeps the score of a match and finds it again', async ({ page }) => {
  const errors = errorsOf(page)
  await visit(page)

  await page.getByRole('textbox', { name: 'Match name' }).fill('Friday final')
  await act(page, 'button', 'Add player')
  for (const [index, name] of ['Raka', 'Dina', 'Bimo'].entries()) {
    await page.getByRole('textbox', { name: `Name of player ${index + 1}` }).fill(name)
  }

  // Round 1, with a negative score and a tie. Nothing moves while the cursor stays in the round.
  await enter(page, 'Raka', 1, 20)
  await enter(page, 'Dina', 1, -5)
  await enter(page, 'Bimo', 1, 20)
  expect(await rows(page)).toEqual(['- Raka 0', '- Dina 0', '- Bimo 0'])

  // Leaving the round moves Dina's row under the cursor, which stays in her score.
  await act(page, 'textbox', 'Dina, round 2')
  expect(await rows(page)).toEqual(['1 Raka 20', '1 Bimo 20', '3 Dina -5'.replace('-', '−')])
  await expect(cell(page, 'Dina', 2)).toBeFocused()
  await expect(page.getByTestId('announcement')).toHaveText(
    'Round 1. Raka and Bimo lead with 20. Dina −5.',
  )
  await write(page, 40)
  await enter(page, 'Bimo', 2, 1)
  await leaveScores(page)
  expect(await rows(page)).toEqual(['1 Dina 35', '2 Bimo 21', '3 Raka 20'])

  await act(page, 'button', 'Menu')
  await act(page, 'radio', 'Lowest wins')
  await page.keyboard.press('Escape')
  expect(await rows(page)).toEqual(['1 Raka 20', '2 Bimo 21', '3 Dina 35'])

  await act(page, 'textbox', 'Name of player 3')
  await act(page, 'button', 'Remove Bimo')
  await expect(page.getByRole('dialog')).toContainText('Remove Bimo and 2 scores?')
  await expect(page.getByRole('button', { name: 'Keep' })).toBeFocused()
  await act(page, 'button', 'Keep')
  await expect(page.getByRole('dialog')).toBeHidden()
  await act(page, 'textbox', 'Name of player 3')
  await act(page, 'button', 'Remove Bimo')
  await page.getByRole('dialog').getByRole('button', { name: 'Remove Bimo' }).click()
  expect(await rows(page)).toEqual(['1 Raka 20', '2 Dina 35'])

  await page.reload()
  await ready(page)

  await expect(page.getByRole('textbox', { name: 'Match name' })).toHaveValue('Friday final')
  expect(await rows(page)).toEqual(['1 Raka 20', '2 Dina 35'])
  await expect(cell(page, 'Dina', 1)).toHaveValue('-5')
  await act(page, 'button', 'Menu')
  await expect(page.getByRole('radio', { name: 'Lowest wins' })).toBeChecked()
  expect(errors).toEqual([])
})

test('goes from the last player to the first row of the next round in the new order', async ({
  page,
}) => {
  await visit(page)
  const next = () =>
    isTouch()
      ? pad(page).getByRole('button', { name: 'Next' }).tap()
      : page.keyboard.press('Enter')

  await enter(page, 'Player 1', 1, 3)
  await next()
  await expect(cell(page, 'Player 2', 1)).toBeFocused()
  await write(page, 8)
  await next()

  expect(await rows(page)).toEqual(['1 Player 2 8', '2 Player 1 3'])
  await expect(cell(page, 'Player 2', 2)).toBeFocused()
  await write(page, 4)
  await expect(cell(page, 'Player 2', 2)).toHaveValue('4')
})

/** A stored match of 16 players. */
const sixteen = JSON.stringify({
  version: 1,
  name: 'Quiz',
  winRule: 'highest',
  status: 'live',
  roundCount: 20,
  players: Array.from({ length: 16 }, (_, i) => ({
    id: `p${i}`,
    name: `Team ${i + 1}`,
    scores: Array(20).fill(null),
  })),
})

test('keeps the active score in view, above the score pad and between the fixed columns', async ({
  page,
}) => {
  await page.addInitScript((match) => localStorage.setItem('salip.match', match), sixteen)
  await visit(page)

  /** Whether all of the active score can be seen: nothing lies over any of its corners. */
  const seen = () =>
    page.evaluate(() => {
      const input = document.activeElement!
      const { left, right, top, bottom } = input.getBoundingClientRect()
      return [
        [left + 2, top + 2],
        [right - 2, top + 2],
        [left + 2, bottom - 2],
        [right - 2, bottom - 2],
      ].every(([x, y]) => document.elementFromPoint(x, y) === input)
    })

  // A row that the pad is about to cover.
  await act(page, 'textbox', 'Team 11, round 1')
  await expect.poll(seen).toBe(true)

  // Round after round to the right, under the total column and back under the names.
  for (let round = 2; round <= 14; round++) {
    await page.keyboard.press('ArrowRight')
    await expect(cell(page, 'Team 11', round)).toBeFocused()
    expect(await seen()).toBe(true)
  }
  for (let round = 13; round >= 1; round--) {
    await page.keyboard.press('ArrowLeft')
    expect(await seen()).toBe(true)
  }
})

test('follows what another tab does', async ({ page, context }) => {
  await visit(page)
  const other = await context.newPage()
  await visit(other)

  await page.getByRole('textbox', { name: 'Name of player 2' }).fill('Dina')
  await expect(other.getByRole('textbox', { name: 'Name of player 2' })).toHaveValue('Dina')

  await page.bringToFront()
  await enter(page, 'Dina', 1, 7)
  await expect(cell(other, 'Dina', 1)).toHaveValue('7')
  expect(await rows(other)).toEqual(['- Player 1 0', '- Dina 0'])

  await leaveScores(page)
  await expect.poll(() => rows(other)).toEqual(['1 Dina 7', '2 Player 1 0'])
})

test('draws a first visit before the application has loaded, but not over a stored match', async ({
  page,
}) => {
  await page.route('**/_next/static/**/*.js', (route) => route.abort())
  const nextStep = page.getByText('Name the match and players, then enter round 1.')
  const matchName = page.getByRole('textbox', { name: 'Match name' })

  await page.goto('/')
  await expect(nextStep).toBeVisible()
  await expect(matchName).toBeVisible()

  await page.evaluate(() => localStorage.setItem('salip.match', '{}'))
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Salip' })).toBeAttached()
  await expect(nextStep).toBeHidden()
  await expect(matchName).toBeHidden()
})
