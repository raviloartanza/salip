import { type Browser, expect, type Page, test } from '@playwright/test'
import {
  act,
  address,
  button,
  cell,
  columns,
  enter,
  errorsOf,
  isTouch,
  leaveScores,
  openTable,
  panel,
  ready,
  seed,
  standings,
  switched,
  toTable,
  toWindow,
  visit,
} from './support'

const THREE: [string, number][] = [
  ['Raka', 130],
  ['Dina', 145],
  ['Bimo', 98],
]
const EIGHT: [string, number][] = [
  ...THREE,
  ['Sari', 40],
  ['Tono', 77],
  ['Wulan', 12],
  ['Agus', 5],
  ['Maya', 2],
]

const QUESTION = 'End the match? Scores are locked, and you can reopen it.'
const dialog = (page: Page) => page.getByRole('dialog')

/** The champions of the last picture as "name total". */
const champions = async (page: Page) => {
  await expect(page.getByRole('list', { name: /^Champions?$/ })).toBeVisible()
  return (await standings(page)).map((column) => column.replace(/^1 /, ''))
}

/** The final standings along the bottom, as "rank name total". */
const finalRows = (page: Page) =>
  page
    .getByRole('list', { name: 'Final standings' })
    .locator('li')
    .evaluateAll((all) => all.map((row) => [...row.children].map((c) => c.textContent).join(' ')))

const announced = (page: Page) => page.getByTestId('board-announcement')

/** From the Table window. The last picture is on the Scoreboard. */
async function end(page: Page) {
  await panel(page, 'Match')
  await act(page, 'button', 'End match')
  await expect(dialog(page)).toContainText(QUESTION)
  await expect(button(page, 'Keep playing')).toBeFocused()
  await dialog(page).getByRole('button', { name: 'End match' }).click()
  await expect(page.getByRole('list', { name: 'Final standings' })).toBeVisible()
  await switched(page)
}

test('a match can be ended once it holds a score', async ({ page }) => {
  await openTable(page)
  await panel(page, 'Match')
  await expect(button(page, 'End match')).toBeDisabled()

  await panel(page, 'Table')
  await enter(page, 'Player 1', 1, 0)

  await panel(page, 'Match')
  await expect(button(page, 'End match')).toBeEnabled()
  await act(page, 'button', 'End match')
  await act(page, 'button', 'Keep playing')
  await expect(dialog(page)).toBeHidden()
  await expect(button(page, 'End match')).toBeVisible()
})

test('ends from the Table, locks, is found again, reopens, and makes room for the next match', async ({
  page,
}) => {
  const errors = errorsOf(page)
  await seed(page, THREE)
  await openTable(page)

  // Raka's second round is still being written when the match ends, and counts.
  await enter(page, 'Raka', 2, 20)
  await end(page)

  expect(await champions(page)).toEqual(['Raka 150'])
  await expect(columns(page)).toContainText('Champion')
  expect(await finalRows(page)).toEqual(['1 Raka 150', '2 Dina 145', '3 Bimo 98'])
  await expect(announced(page)).toHaveText('Final. Raka wins with 150. Dina 145. Bimo 98.')

  // Locked.
  await toTable(page)
  await expect(cell(page, 'Raka', 2)).toHaveJSProperty('readOnly', true)
  await act(page, 'textbox', 'Raka, round 2')
  if (isTouch()) await expect(page.getByRole('group', { name: 'Score pad' })).toBeHidden()
  else await page.keyboard.type('9')
  await expect(cell(page, 'Raka', 2)).toHaveValue('20')
  await expect(button(page, 'Add player')).toHaveCount(0)
  await expect(page.getByText('The match has ended. Scores are locked.')).toBeVisible()
  await panel(page, 'Match')
  await expect(button(page, 'New match')).toBeVisible()

  // A reload gets the last picture.
  await toWindow(page, 'Scoreboard')
  await page.reload()
  await ready(page)
  expect(await champions(page)).toEqual(['Raka 150'])

  // Reopened: the columns again.
  await toTable(page)
  await panel(page, 'Match')
  await act(page, 'button', 'Reopen')
  await expect(button(page, 'End match')).toBeVisible()
  await toWindow(page, 'Scoreboard')
  await expect.poll(() => standings(page)).toEqual(['1 Raka 150', '2 Dina 145', '3 Bimo 98'])
  await expect(page.getByRole('list', { name: 'Final standings' })).toHaveCount(0)

  await toTable(page)
  await enter(page, 'Raka', 2, 5)
  await end(page)

  expect(await champions(page)).toEqual(['Dina 145'])
  expect(await finalRows(page)).toEqual(['1 Dina 145', '2 Raka 135', '3 Bimo 98'])

  // The next match, with the same players in the order in which they stand.
  await toTable(page)
  await panel(page, 'Match')
  await act(page, 'button', 'New match')
  await expect(dialog(page)).toContainText('Start a new match? The scores of this one are lost.')
  await expect(button(page, 'Keep')).toBeFocused()
  await act(page, 'button', 'Same players')

  await panel(page, 'Match')
  await expect(button(page, 'End match')).toBeDisabled()
  await toWindow(page, 'Scoreboard')
  await expect.poll(() => standings(page)).toEqual(['- Dina 0', '- Raka 0', '- Bimo 0'])
  await expect(button(page, 'Enter scores')).toBeVisible()

  // And an empty one.
  await toTable(page)
  await panel(page, 'Match')
  await act(page, 'button', 'New match')
  await act(page, 'button', 'Empty match')

  await expect(page.locator('tbody tr[data-player]')).toHaveCount(2)
  expect(errors).toEqual([])
})

test('sets joint champions side by side', async ({ page }) => {
  await seed(page, [
    ['Raka', 145],
    ['Dina', 145],
    ['Bimo', 98],
  ])
  await openTable(page)

  await end(page)

  expect(await champions(page)).toEqual(['Raka 145', 'Dina 145'])
  const [first, second] = await columns(page).evaluateAll((all) =>
    all.map((column) => column.getBoundingClientRect().toJSON() as DOMRect),
  )
  expect(first.width).toBeCloseTo(second.width, 0)
  expect(second.left).toBeGreaterThanOrEqual(first.right - 1)
})

test('shows all 8 players and their ranks on the last picture without scrolling', async ({
  page,
}) => {
  await seed(page, EIGHT)
  await openTable(page)

  await end(page)

  const rows = page.getByRole('list', { name: 'Final standings' }).locator('li')
  await expect(rows).toHaveCount(8)
  for (const row of await rows.all()) await expect(row).toBeInViewport({ ratio: 1 })
  const { width, height } = page.viewportSize()!
  const sizes = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    document.documentElement.scrollHeight,
  ])
  expect(sizes).toEqual([width, height])
})

async function viewer(browser: Browser) {
  const context = await browser.newContext({ extraHTTPHeaders: address() })
  const page = await context.newPage()
  return { context, page, errors: errorsOf(page) }
}

test('is followed on a shared Scoreboard: the end, the reopening, and the next match', async ({
  page,
  browser,
}) => {
  const errors = errorsOf(page)
  await page.setExtraHTTPHeaders(address())
  await seed(page, THREE)
  await openTable(page)
  await panel(page, 'Display')
  await act(page, 'button', 'Start sharing')
  await expect(page.getByText('Live', { exact: true })).toBeVisible()
  const link = `http://${await page.getByTestId('share-link').textContent()}`
  const watching = await viewer(browser)
  await watching.page.goto(link)
  await expect(columns(watching.page)).toHaveCount(3)

  await end(page)

  await expect.poll(() => champions(watching.page)).toEqual(['Dina 145'])
  await expect(announced(watching.page)).toHaveText(
    'Final. Dina wins with 145. Raka 130. Bimo 98.',
  )
  // Nothing on it changes anything: fullscreen and the theme mode.
  await expect(watching.page.getByRole('button')).toHaveCount(2)

  // Whoever opens the link after the end gets the last picture at once.
  const late = await viewer(browser)
  await late.page.goto(link)
  await expect.poll(() => champions(late.page)).toEqual(['Dina 145'])

  await toTable(page)
  await panel(page, 'Match')
  await act(page, 'button', 'Reopen')
  await expect
    .poll(() => standings(watching.page))
    .toEqual(['1 Dina 145', '2 Raka 130', '3 Bimo 98'])
  await expect(watching.page.getByRole('list', { name: 'Final standings' })).toHaveCount(0)

  await panel(page, 'Table')
  await enter(page, 'Raka', 2, 40)
  await leaveScores(page)
  await expect
    .poll(() => standings(watching.page))
    .toEqual(['1 Raka 170', '2 Dina 145', '3 Bimo 98'])
  await end(page)
  await expect.poll(() => champions(watching.page)).toEqual(['Raka 170'])

  // The share goes on into the next match, under the same link.
  await toTable(page)
  await panel(page, 'Match')
  await act(page, 'button', 'New match')
  await act(page, 'button', 'Same players')
  await expect.poll(() => standings(watching.page)).toEqual(['- Raka 0', '- Dina 0', '- Bimo 0'])
  await panel(page, 'Display')
  await expect(page.getByText('Live', { exact: true })).toBeVisible()

  expect(errors).toEqual([])
  expect(watching.errors).toEqual([])
  expect(late.errors).toEqual([])
  await watching.context.close()
  await late.context.close()
})

test('shows the last picture of a match stored as ended, and announces no change', async ({
  page,
}) => {
  await seed(page, THREE, { status: 'ended' })

  await visit(page)

  expect(await champions(page)).toEqual(['Dina 145'])
  await expect(announced(page)).toHaveText('')
})
