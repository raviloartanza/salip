import { expect, type Page, test } from '@playwright/test'
import {
  act,
  button,
  columns,
  covered,
  enter,
  errorsOf,
  leaveScores,
  openTable,
  ready,
  seed,
  standings,
  stir,
  storedMatch,
  toTable,
  toWindow,
  visit,
} from './support'

const boxes = (page: Page) =>
  columns(page).evaluateAll((all) =>
    all.map((column) => {
      const { left, right, width } = column.getBoundingClientRect()
      return { left, right, width }
    }),
  )

/** The colour of a column against the page's: the accent for a leader. */
const painted = (page: Page) =>
  columns(page).evaluateAll((all) => all.map((column) => getComputedStyle(column).backgroundColor))

const scoreboard = (page: Page) => page.getByRole('main', { name: 'Scoreboard' })
const navbar = (page: Page) => page.getByRole('navigation', { name: 'Windows' })

const EIGHT: [string, number][] = [
  ['Dina', 80],
  ['Raka', 70],
  ['Bimo', 60],
  ['Sari', 50],
  ['Tono', 40],
  ['Wulan', 30],
  ['Agus', 20],
  ['Maya', 10],
]

const THREE: [string, number][] = [
  ['Raka', 20],
  ['Dina', 10],
  ['Bimo', 5],
]

test('draws the standings as columns, the leader first and wider', async ({ page }) => {
  const errors = errorsOf(page)
  await seed(page, THREE)
  await visit(page)

  expect(await standings(page)).toEqual(['1 Raka 20', '2 Dina 10', '3 Bimo 5'])
  const [leader, second, third] = await boxes(page)
  expect(leader.left).toBe(0)
  expect(third.right).toBeCloseTo(page.viewportSize()!.width, 0)
  expect(leader.width / second.width).toBeCloseTo(1.75, 1)
  expect(third.width).toBeCloseTo(second.width, 0)
  const [accent, plain, other] = await painted(page)
  expect(accent).not.toBe(plain)
  expect(other).toBe(plain)
  await expect(columns(page).first()).toContainText('Leader')
  await expect(page.getByRole('list', { name: 'Standings' })).toBeVisible()
  await expect(page.getByRole('table')).toBeHidden()
  expect(errors).toEqual([])
})

test('shows a tie as one rank, with a wide column for each', async ({ page }) => {
  await seed(page, [
    ['Raka', 20],
    ['Dina', 20],
    ['Bimo', 5],
  ])
  await visit(page)

  expect(await standings(page)).toEqual(['1 Raka 20', '1 Dina 20', '3 Bimo 5'])
  const [first, second, last] = await boxes(page)
  expect(first.width).toBeCloseTo(second.width, 0)
  expect(first.width / last.width).toBeCloseTo(1.75, 1)
  await expect(page.locator('.column[data-lead]')).toHaveCount(2)
})

test('keeps the columns equal when everybody leads', async ({ page }) => {
  await seed(page, [
    ['Raka', 7],
    ['Dina', 7],
  ])
  await visit(page)

  const [first, second] = await boxes(page)
  expect(first.width).toBeCloseTo(second.width, 0)
  await expect(page.locator('.column[data-lead]')).toHaveCount(2)
})

// The size of the names is taken from the height they have, so one may fill it to the pixel.
test('writes a name that has room for it in whole', async ({ page }) => {
  await seed(page, [['Bimo', 40], ['Dina'], ['Raka'], ['Sari']])
  await visit(page)
  await page.evaluate(() => document.fonts.ready)

  const name = page.locator('[data-columns] > [data-lead] [data-name]')
  const still = { animations: 'disabled' } as const
  const drawn = await name.screenshot(still)
  // An ellipsis changes nothing a script can read: only what is painted shows it.
  await name.evaluate((element) => (element.style.textOverflow = 'clip'))
  expect((await name.screenshot(still)).equals(drawn)).toBe(true)
})

test('shows 8 players without scrolling, the navbar clear of them', async ({ page }) => {
  const errors = errorsOf(page)
  await seed(page, EIGHT)
  await visit(page)
  const { width, height } = page.viewportSize()!

  await expect(columns(page)).toHaveCount(8)
  for (const column of await columns(page).all()) await expect(column).toBeInViewport({ ratio: 1 })
  const sizes = await page.evaluate(() => {
    const list = document.querySelector('[data-columns]')!
    const { scrollWidth, scrollHeight } = document.documentElement
    return [scrollWidth, scrollHeight, list.scrollWidth - list.clientWidth]
  })
  expect(sizes).toEqual([width, height, 0])
  await stir(page)
  expect(await covered(page)).toEqual([])
  expect(errors).toEqual([])
})

test('keeps totals readable across a room for 8 players on a laptop', async ({ page }) => {
  test.skip(test.info().project.name !== 'laptop', 'NFR-07 is about a laptop')
  await seed(
    page,
    EIGHT.map(([name], i): [string, number] => [name, i === 7 ? -999 : 9999 - i]),
  )
  await visit(page)

  // The height of a figure as it is drawn, not of its line.
  const heights = await page.locator('.column [data-total]').evaluateAll((all) =>
    all.map((total) => {
      const style = getComputedStyle(total)
      const context = document.createElement('canvas').getContext('2d')!
      context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
      return context.measureText('0').actualBoundingBoxAscent
    }),
  )

  expect(Math.min(...heights)).toBeGreaterThanOrEqual(48)
})

test('follows what another tab settles, at once, and announces it', async ({ page, context }) => {
  const errors = errorsOf(page)
  await seed(page, THREE)
  await visit(page)
  const operator = await context.newPage()
  await openTable(operator)

  await enter(operator, 'Bimo', 2, 50)
  await leaveScores(operator)

  await expect(page.getByTestId('board-announcement')).toHaveText(
    'Bimo leads with 55. Raka 20. Dina 10.',
  )
  expect(await standings(page)).toEqual(['1 Bimo 55', '2 Raka 20', '3 Dina 10'])
  expect(errors).toEqual([])
})

test('opens on the Scoreboard and stays in the window that was in view', async ({ page }) => {
  const errors = errorsOf(page)
  await seed(page, THREE)
  await visit(page)
  await expect(scoreboard(page)).toBeVisible()
  await expect(button(page, 'Scoreboard')).toHaveAttribute('aria-current', 'true')

  await toWindow(page, 'Table')
  await expect(page.getByRole('table')).toBeVisible()
  await expect(scoreboard(page)).toBeHidden()
  await page.reload()
  await ready(page)
  await expect(page.getByRole('table')).toBeVisible()

  await toWindow(page, 'Scoreboard')
  await page.reload()
  await ready(page)
  await expect(scoreboard(page)).toBeVisible()
  await expect(page.getByRole('table')).toBeHidden()
  expect(errors).toEqual([])
})

test('the navbar leaves the Scoreboard after 3 seconds and returns, and stays on the Table', async ({
  page,
}) => {
  await seed(page, THREE)
  await visit(page)

  await expect(navbar(page)).not.toBeInViewport({ timeout: 6000 })
  await stir(page)
  await expect(navbar(page)).toBeInViewport()
  await expect(navbar(page)).not.toBeInViewport({ timeout: 6000 })
  // The focus brings it up and keeps it there.
  await page.keyboard.press('Tab')
  await expect(button(page, 'Scoreboard')).toBeFocused()
  await page.waitForTimeout(3600)
  await expect(navbar(page)).toBeInViewport()

  await act(page, 'button', 'Table')
  await page.waitForTimeout(3600)
  await expect(navbar(page)).toBeInViewport()
})

test('offers "Enter scores" until the match holds a score', async ({ page }) => {
  await visit(page)

  expect(await standings(page)).toEqual(['- Player 1 0', '- Player 2 0'])
  await expect(navbar(page)).toHaveCount(0)
  const [first, second] = await boxes(page)
  expect(first.width).toBeCloseTo(second.width, 0)
  expect(await covered(page)).toEqual([])
  // It stays, unlike the navbar.
  await page.waitForTimeout(3600)
  await expect(button(page, 'Enter scores')).toBeInViewport()

  await toTable(page)
  await enter(page, 'Player 2', 1, 5)
  // The score pad lies over the navbar.
  await leaveScores(page)
  await toWindow(page, 'Scoreboard')

  await expect(button(page, 'Enter scores')).toHaveCount(0)
  await expect(navbar(page)).toBeVisible()
  await expect.poll(() => standings(page)).toEqual(['1 Player 2 5', '2 Player 1 0'])
})

test('draws the first visit before the application has loaded, but not where something else belongs', async ({
  page,
}) => {
  await page.route('**/_next/static/**/*.js', (route) => route.abort())

  await page.goto('/')
  await expect(page.getByText('Player 1', { exact: true })).toBeVisible()
  await expect(button(page, 'Enter scores')).toBeVisible()

  // The Table was in view, so the first visit does not stand in for it.
  await page.evaluate(() => sessionStorage.setItem('salip.window', 'table'))
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Salip' })).toBeAttached()
  await expect(page.getByText('Player 1', { exact: true })).toBeHidden()

  // Nor for a stored match, which is another one.
  await page.evaluate((match) => {
    sessionStorage.clear()
    localStorage.setItem('salip.match', match)
  }, storedMatch(THREE))
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Salip' })).toBeAttached()
  await expect(page.getByText('Player 1', { exact: true })).toBeHidden()
})

test('scrolls sideways rather than squeezing the columns when zoomed past what fits', async ({
  page,
}) => {
  test.skip(test.info().project.name !== 'phone', 'A phone zoomed to 200 percent')
  // Zoomed to 200 percent, a 390 by 844 screen is this many CSS pixels.
  await page.setViewportSize({ width: 195, height: 422 })
  await seed(page, EIGHT)
  await visit(page)

  const [smallest, hidden] = await page
    .locator('[data-columns]')
    .evaluate((list) => [
      Math.min(...[...list.children].map((column) => column.getBoundingClientRect().width)),
      list.scrollWidth - list.clientWidth,
    ])
  expect(smallest).toBeGreaterThanOrEqual(32)
  expect(hidden).toBeGreaterThan(0)
  await columns(page).last().scrollIntoViewIfNeeded()
  await expect(columns(page).last()).toBeInViewport({ ratio: 1 })
})
