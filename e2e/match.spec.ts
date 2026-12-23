import { expect, test } from '@playwright/test'
import {
  act,
  button,
  cell,
  enter,
  errorsOf,
  isTouch,
  leaveScores,
  openTable,
  pad,
  panel,
  ready,
  rows,
  seed,
  standings,
  toTable,
  visit,
  write,
} from './support'

test('a first visit shows an empty match and leads to the Table', async ({ page }) => {
  const errors = errorsOf(page)
  await visit(page)
  expect(await standings(page)).toEqual(['- Player 1 0', '- Player 2 0'])

  if (isTouch()) {
    await act(page, 'button', 'Enter scores')
  } else {
    // By keyboard, the focus goes on to the first name.
    await button(page, 'Enter scores').focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('textbox', { name: 'Name of player 1' })).toBeFocused()
  }

  expect(await rows(page)).toEqual(['- Player 1 0', '- Player 2 0'])
  await expect(page.getByText('Name your players, then enter round 1.')).toBeVisible()
  await expect(pad(page)).toBeHidden()
  expect(errors).toEqual([])
})

test('keeps the score of a match and finds it again', async ({ page }) => {
  const errors = errorsOf(page)
  await openTable(page)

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
  expect(await rows(page)).toEqual(['1 Raka 20', '1 Bimo 20', '3 Dina −5'])
  await expect(cell(page, 'Dina', 2)).toBeFocused()
  await expect(page.getByTestId('announcement')).toHaveText('Raka and Bimo lead with 20. Dina −5.')
  await write(page, 40)
  await enter(page, 'Bimo', 2, 1)
  await leaveScores(page)
  expect(await rows(page)).toEqual(['1 Dina 35', '2 Bimo 21', '3 Raka 20'])

  await panel(page, 'Match')
  await act(page, 'radio', 'Lowest wins')
  await panel(page, 'Table')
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

  // The Table was in view, and is again.
  await page.reload()
  await ready(page)

  expect(await rows(page)).toEqual(['1 Raka 20', '2 Dina 35'])
  await expect(cell(page, 'Dina', 1)).toHaveValue('-5')
  await panel(page, 'Match')
  await expect(page.getByRole('radio', { name: 'Lowest wins' })).toBeChecked()
  expect(errors).toEqual([])
})

test('goes from the last player to the first row of the next round in the new order', async ({
  page,
}) => {
  await openTable(page)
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

test('keeps the active score in view, above the score pad and between the fixed columns', async ({
  page,
}) => {
  // Low enough for the score pad to cover the last rows.
  if (isTouch()) await page.setViewportSize({ width: page.viewportSize()!.width, height: 560 })
  await seed(
    page,
    Array.from({ length: 8 }, (_, i): [string] => [`Team ${i + 1}`]),
    { roundCount: 20 },
  )
  await openTable(page)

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

  await page.locator('input[data-round="1"]').nth(7).focus()
  await expect.poll(seen).toBe(true)

  // Round after round to the right, under the total column and back under the names.
  for (let round = 2; round <= 14; round++) {
    await page.keyboard.press('ArrowRight')
    await expect(cell(page, 'Team 8', round)).toBeFocused()
    expect(await seen()).toBe(true)
  }
  for (let round = 13; round >= 1; round--) {
    await page.keyboard.press('ArrowLeft')
    expect(await seen()).toBe(true)
  }
})

test('follows what another tab does', async ({ page, context }) => {
  await openTable(page)
  const other = await context.newPage()
  await visit(other)
  await toTable(other)

  await page.bringToFront()
  await page.getByRole('textbox', { name: 'Name of player 2' }).fill('Dina')
  await expect(other.getByRole('textbox', { name: 'Name of player 2' })).toHaveValue('Dina')

  await enter(page, 'Dina', 1, 7)
  await expect(cell(other, 'Dina', 1)).toHaveValue('7')
  expect(await rows(other)).toEqual(['- Player 1 0', '- Dina 0'])

  await leaveScores(page)
  await expect.poll(() => rows(other)).toEqual(['1 Dina 7', '2 Player 1 0'])
})

test('one tap reaches the score that is tapped, also after the keyboard had the focus', async ({
  page,
}) => {
  test.skip(!isTouch(), 'a finger')
  // The narrowest screen, where the pad takes the most of the height.
  if (test.info().project.name === 'phone') await page.setViewportSize({ width: 320, height: 568 })
  await seed(page, [['Raka'], ['Dina'], ['Bimo'], ['Sari']])
  await openTable(page)
  // By a keyboard of its own, which the pad stays away for.
  await cell(page, 'Raka', 1).focus()
  await page.keyboard.press('ArrowRight')
  await expect(pad(page)).toBeHidden()

  await cell(page, 'Sari', 1).tap()

  await expect(cell(page, 'Sari', 1)).toBeFocused()
  await expect(pad(page)).toBeVisible()
  // The key with a word and an arrow holds both, also where it is narrowest.
  const next = pad(page).getByRole('button', { name: 'Next', exact: true })
  expect(await next.evaluate((key) => key.scrollWidth - key.clientWidth)).toBeLessThanOrEqual(0)
})
