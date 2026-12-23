import { expect, test } from '@playwright/test'
import {
  act,
  button,
  cell,
  closeCard,
  enter,
  errorsOf,
  inCard,
  isPhone,
  isTouch,
  leaveScores,
  message,
  openCard,
  openTable,
  pad,
  ready,
  rows,
  seed,
  standings,
  stay,
  toTable,
  toWindow,
  undo,
  visit,
  write,
} from './support'

test('a first visit shows an empty match and leads to the Table', async ({ page }) => {
  const errors = errorsOf(page)
  await visit(page)
  expect(await standings(page)).toEqual(['- Player 1 0', '- Player 2 0'])

  if (isTouch()) {
    await act(page, 'button', 'Table')
  } else {
    await button(page, 'Table').focus()
    await page.keyboard.press('Enter')
  }
  await expect(page.getByRole('table')).toBeVisible()

  expect(await rows(page)).toEqual(['- Player 1 0', '- Player 2 0'])
  await expect(page.getByText('Name your players, then enter round 1.')).toBeVisible()
  await expect(pad(page)).toBeHidden()
  expect(errors).toEqual([])
})

test('keeps the score of a match and finds it again', async ({ page }) => {
  const errors = errorsOf(page)
  await stay(page)
  await openTable(page)

  await page.getByRole('textbox', { name: 'Add player' }).fill('Bimo')
  await page.keyboard.press('Enter')
  for (const [index, name] of ['Raka', 'Dina'].entries()) {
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

  await inCard(page, 'Match', 'radio', 'Lowest wins')
  await closeCard(page, 'Match')
  expect(await rows(page)).toEqual(['1 Raka 20', '2 Bimo 21', '3 Dina 35'])

  // Removed at once, and taken back from the message.
  await act(page, 'textbox', 'Name of player 3')
  await act(page, 'button', 'Remove Bimo')
  await expect(message(page)).toContainText('Bimo and 2 scores removed.')
  await expect.poll(() => rows(page)).toEqual(['1 Raka 20', '2 Dina 35'])
  await undo(page)
  await expect.poll(() => rows(page)).toEqual(['1 Raka 20', '2 Bimo 21', '3 Dina 35'])
  await act(page, 'textbox', 'Name of player 3')
  await act(page, 'button', 'Remove Bimo')
  await expect.poll(() => rows(page)).toEqual(['1 Raka 20', '2 Dina 35'])

  // The Table was in view, and is again.
  await page.reload()
  await ready(page)

  expect(await rows(page)).toEqual(['1 Raka 20', '2 Dina 35'])
  await expect(cell(page, 'Dina', 1)).toHaveValue('−5')
  await openCard(page, 'Match')
  await expect(page.getByRole('radio', { name: 'Lowest wins' })).toBeChecked()
  expect(errors).toEqual([])
})

test('keeps the figures of a score whole at rest, and notches a flap that has a colour', async ({
  page,
}) => {
  await seed(page, [
    ['Raka', 20],
    ['Dina', 9],
  ])
  await openTable(page)
  // The line that lies over a score, and the notches painted on a flap of its own colour.
  const drawn = (player: string, round: number) =>
    cell(page, player, round).evaluate((input) => ({
      lined: getComputedStyle(input.parentElement!, '::after').content !== 'none',
      notched: getComputedStyle(input).backgroundImage.includes('gradient'),
    }))

  // Raka's 20 is the best score of its round, and Dina's 9 is not.
  expect(await drawn('Raka', 1)).toEqual({ lined: false, notched: true })
  expect(await drawn('Dina', 1)).toEqual({ lined: false, notched: false })
  // An empty score is a line.
  expect(await drawn('Dina', 2)).toEqual({ lined: true, notched: false })
})

test('gives two players large rows, and keeps names and long figures whole in them', async ({
  page,
}) => {
  const lowest = Array<number>(10).fill(-99999)
  await seed(
    page,
    [
      ['Muhammad', ...lowest],
      ['Player 1', ...lowest],
    ],
    { roundCount: 10 },
  )
  await openTable(page)

  const height = () =>
    page.locator('tbody tr[data-player]').evaluateAll((rows) => rows[0].clientHeight)
  await expect.poll(height).toBeGreaterThan(140)
  // What is wider than its place is cut, or lies over its neighbour.
  const over = () =>
    page.locator('.board-scroll').evaluate((board) =>
      [...board.querySelectorAll<HTMLElement>('tbody tr[data-player] input, .total-figure')]
        .filter((each) => each.scrollWidth > each.clientWidth)
        .map((each) => (each as HTMLInputElement).value ?? each.textContent),
    )
  await expect.poll(over).toEqual([])
})

// A phone's names are no larger than their column lets them be, and a rank stands in one line with
// its name (DESIGN.md, Typography).
test('sets a rank no larger than the name beside it', async ({ page }) => {
  await seed(page, [
    ['Raka', 1],
    ['Dina', 2],
  ])
  await openTable(page)

  const sizes = () =>
    page.locator('tbody tr[data-player]').evaluateAll((rows) =>
      rows.map((row) => {
        const size = (selector: string) =>
          parseFloat(getComputedStyle(row.querySelector(selector)!).fontSize)
        return size('td[data-part="rank"]') - size('input[data-name]')
      }),
    )
  await expect.poll(sizes).toEqual([0, 0])
})

test('goes from the last player to the first row of the next round in the new order', async ({
  page,
}) => {
  await stay(page)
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

test('rests a round flush beside the names, however it was scrolled', async ({ page }) => {
  // Where a phone's columns leave a round the least room.
  if (isPhone()) await page.setViewportSize({ width: 320, height: 640 })
  await seed(page, [['Dina'], ['Raka']], { roundCount: 20 })
  await openTable(page)
  const board = page.locator('.board-scroll')

  await board.evaluate((element) => (element.scrollLeft = 30))

  await expect
    .poll(() =>
      board.evaluate((element) => {
        const names = element.querySelector('thead [data-part="name"]')!.getBoundingClientRect().right
        const heads = [...element.querySelectorAll('thead [data-col]')]
        return Math.min(...heads.map((head) => Math.abs(head.getBoundingClientRect().left - names)))
      }),
    )
    .toBeLessThanOrEqual(1)
})

test('shows names of 8 letters whole on the board, where the rows are tall', async ({ page }) => {
  if (isPhone()) await page.setViewportSize({ width: 320, height: 640 })
  await seed(page, [
    ['Muhammad', 2],
    ['Wulandar', 1],
  ])
  await openTable(page)

  await expect
    .poll(() =>
      page
        .locator('.board-table input[data-name]')
        .evaluateAll((fields) =>
          (fields as HTMLInputElement[])
            .filter((field) => field.scrollWidth > field.clientWidth)
            .map((field) => field.value),
        ),
    )
    .toEqual([])
})

test('keeps a message clear of the line that names the next step', async ({ page }) => {
  await seed(page, [
    ['Dina', 2],
    ['Raka', 1],
  ])
  await openTable(page)
  await inCard(page, 'Match', 'button', 'Empty')
  const hint = page.getByText('Name your players, then enter round 1.')
  await expect(hint).toBeVisible()

  // Once it has slid in.
  await expect
    .poll(async () => {
      const [over, under] = [await message(page).boundingBox(), await hint.boundingBox()]
      return over!.x >= 0 && over!.y + over!.height <= under!.y
    })
    .toBe(true)
})

test('shows the largest total and distance whole in their column', async ({ page }) => {
  await seed(page, [['Dina', 1000], ['Bimo', ...Array(10).fill(-99999)]], { roundCount: 10 })
  await openTable(page)
  const total = page.locator('.board-table tbody tr[data-player] [data-part="total"]').last()
  await expect(total).toContainText('1000990 behind')

  const spill = () =>
    total.evaluate((cell) => {
      const room = cell.getBoundingClientRect()
      return [...cell.querySelectorAll('.total-figure, .distance')].filter((text) => {
        const range = document.createRange()
        range.selectNodeContents(text)
        const box = range.getBoundingClientRect()
        return box.left < room.left - 0.5 || box.right > room.right + 0.5
      }).length
    })

  await expect.poll(spill).toBe(0)
})

test('gives a finger 44 px on every score and on the main button', async ({ page }) => {
  test.skip(!isTouch(), 'a finger')
  // Where the rows are at their least: a narrow phone, then the same one on its side.
  const sizes = isPhone()
    ? [
        { width: 320, height: 640 },
        { width: 844, height: 390 },
      ]
    : [page.viewportSize()!]
  await seed(
    page,
    Array.from({ length: 8 }, (_, i): [string, number] => [`Team ${i + 1}`, i]),
  )
  await openTable(page)

  for (const size of sizes) {
    await page.setViewportSize(size)
    await expect
      .poll(() =>
        page
          .locator('.board-table input[data-round], .main-button')
          .evaluateAll((targets) =>
            Math.min(
              ...targets
                .filter((target) => target.getClientRects().length)
                .map((target) => Math.round(target.getBoundingClientRect().height)),
            ),
          ),
      )
      .toBeGreaterThanOrEqual(44)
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

test('shows the Scoreboard after a round, and comes back to the next one', async ({ page }) => {
  const errors = errorsOf(page)
  await seed(page, [['Raka'], ['Dina'], ['Bimo']])
  await openTable(page)
  const next = () =>
    isTouch()
      ? pad(page).getByRole('button', { name: 'Next' }).tap()
      : page.keyboard.press('Enter')

  await enter(page, 'Raka', 1, 3)
  await next()
  await write(page, 9)
  await next()
  await write(page, 5)
  await next()

  await expect(page.getByRole('main', { name: 'Scoreboard' })).toBeVisible()
  await expect.poll(() => standings(page)).toEqual(['1 Dina 9', '2 Bimo 5', '3 Raka 3'])
  await toWindow(page, 'Table')
  await expect(cell(page, 'Dina', 2)).toBeFocused()

  // Turned off, the Table stays.
  await inCard(page, 'Settings', 'switch', 'Show the Scoreboard after each round')
  await closeCard(page, 'Settings')
  await enter(page, 'Dina', 2, 1)
  await next()
  await write(page, 1)
  await next()
  await write(page, 1)
  await next()
  await expect(cell(page, 'Dina', 3)).toBeFocused()
  await expect(page.getByRole('table')).toBeVisible()
  expect(errors).toEqual([])
})

test('takes a change back with Undo, and with the keyboard', async ({ page }) => {
  await stay(page)
  await seed(page, [['Raka', 4], ['Dina', 2]])
  await openTable(page)
  await enter(page, 'Dina', 2, 30)
  await leaveScores(page)
  await expect.poll(() => rows(page)).toEqual(['1 Dina 32', '2 Raka 4'])

  await act(page, 'button', 'Undo')
  await expect.poll(() => rows(page)).toEqual(['1 Raka 4', '2 Dina 2'])

  await enter(page, 'Raka', 2, 1)
  await leaveScores(page)
  await page.keyboard.press('Control+z')
  await expect.poll(() => rows(page)).toEqual(['1 Raka 4', '2 Dina 2'])
  await expect(button(page, 'Undo')).toBeDisabled()
})
