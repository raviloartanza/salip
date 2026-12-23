import { expect, type Page, test } from '@playwright/test'
import {
  act,
  blocks,
  button,
  covered,
  dock,
  drawnTogether,
  enter,
  errorsOf,
  leaveScores,
  openTable,
  ready,
  seed,
  standings,
  stir,
  storedMatch,
  toggle,
  toTable,
  toWindow,
  visit,
} from './support'

const boxes = (page: Page) =>
  blocks(page).evaluateAll((all) =>
    all.map((block) => {
      const { left, right, width } = block.getBoundingClientRect()
      return { left, right, width }
    }),
  )

/** The ground of each block, as it is painted. */
const painted = (page: Page) =>
  blocks(page).evaluateAll((all) => all.map((block) => getComputedStyle(block).backgroundColor))

const spread = (all: { width: number }[]) =>
  Math.max(...all.map((box) => box.width)) - Math.min(...all.map((box) => box.width))

const scoreboard = (page: Page) => page.getByRole('main', { name: 'Scoreboard' })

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

test('draws the standings as blocks of one width, the leader on the accent', async ({ page }) => {
  const errors = errorsOf(page)
  await seed(page, [...THREE, ['Sari', 1]])
  await visit(page)

  expect(await standings(page)).toEqual(['1 Raka 20', '2 Dina 10', '3 Bimo 5', '4 Sari 1'])
  const all = await boxes(page)
  expect(all[0].left).toBe(0)
  expect(all[3].right).toBeCloseTo(page.viewportSize()!.width, 0)
  expect(spread(all)).toBeLessThan(1)
  // Accent for the leader, then black and white in turn by place.
  const [accent, ink, field, again] = await painted(page)
  const under = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  expect(new Set([accent, ink, field]).size).toBe(3)
  expect(again).toBe(ink)
  expect(field).toBe(under)
  await expect(blocks(page).first()).toContainText('Leader')
  await expect(page.getByRole('list', { name: 'Standings' })).toBeVisible()
  await expect(page.getByRole('table')).toBeHidden()
  expect(errors).toEqual([])
})

test('has nothing on it to press, and answers no pointer', async ({ page }) => {
  await seed(page, THREE)
  await visit(page)
  await expect(scoreboard(page).getByRole('button')).toHaveCount(0)
  const before = await boxes(page)

  await blocks(page).nth(1).hover({ force: true })

  await expect(page.locator('.stage')).toHaveCount(0)
  expect(await boxes(page)).toEqual(before)
  await expect(page.getByRole('table')).toBeHidden()
})

test('shows a tie as one rank, each on the accent and parted by a line', async ({ page }) => {
  await seed(page, [
    ['Raka', 20],
    ['Dina', 20],
    ['Bimo', 5],
  ])
  await visit(page)

  expect(await standings(page)).toEqual(['1 Raka 20', '1 Dina 20', '3 Bimo 5'])
  expect(spread(await boxes(page))).toBeLessThan(1)
  const [first, second, last] = await painted(page)
  expect(second).toBe(first)
  expect(last).not.toBe(first)
  await expect(page.locator('.block[data-lead]')).toHaveCount(2)
  await expect(blocks(page).nth(1)).toHaveCSS('border-left-width', '2px')
})

test('keeps the blocks equal when everybody leads', async ({ page }) => {
  await seed(page, [
    ['Raka', 7],
    ['Dina', 7],
  ])
  await visit(page)

  expect(spread(await boxes(page))).toBeLessThan(1)
  await expect(page.locator('.block[data-lead]')).toHaveCount(2)
})

// The size of the names is taken from the height they have, so one may fill it to the pixel.
test('writes a name that has room for it in whole', async ({ page }) => {
  await seed(page, [['Bimo', 40], ['Dina'], ['Raka'], ['Sari']])
  await visit(page)
  await page.evaluate(() => document.fonts.ready)

  const name = page.locator('[data-blocks] > [data-lead] [data-name]')
  const still = { animations: 'disabled' } as const
  const drawn = await name.screenshot(still)
  // An ellipsis changes nothing a script can read: only what is painted shows it.
  await name.evaluate((element) => (element.style.textOverflow = 'clip'))
  expect((await name.screenshot(still)).equals(drawn)).toBe(true)
})

test('shows 8 players without scrolling, the toggle clear of them', async ({ page }) => {
  const errors = errorsOf(page)
  await seed(page, EIGHT)
  await visit(page)
  const { width, height } = page.viewportSize()!

  await expect(blocks(page)).toHaveCount(8)
  for (const block of await blocks(page).all()) await expect(block).toBeInViewport({ ratio: 1 })
  const sizes = await page.evaluate(() => {
    const list = document.querySelector('[data-blocks]')!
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
  const heights = await page.locator('.block [data-total]').evaluateAll((all) =>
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

test('the toggle draws together into the logo after 3 seconds, and stays open on the Table', async ({
  page,
}) => {
  await seed(page, THREE)
  await visit(page)
  const table = toggle(page).getByRole('button', { name: 'Table' })
  /** Whether the pointer would meet the word where it stands. */
  const met = () =>
    table.evaluate((word) => {
      const { x, y, width, height } = word.getBoundingClientRect()
      return document.elementFromPoint(x + width / 2, y + height / 2) === word
    })

  await drawnTogether(page, true)
  await expect.poll(met).toBe(false)
  await expect(dock(page).getByRole('button', { name: 'Fullscreen' })).toBeHidden()
  await stir(page)
  await drawnTogether(page, false)
  await expect.poll(met).toBe(true)
  await drawnTogether(page, true)
  // The focus opens it and keeps it open.
  await page.keyboard.press('Tab')
  await drawnTogether(page, false)
  await expect(button(page, 'Scoreboard')).toBeFocused()
  await page.waitForTimeout(3600)
  await drawnTogether(page, false)

  await act(page, 'button', 'Table')
  await page.waitForTimeout(3600)
  await drawnTogether(page, false)
})

test('keeps the toggle open until the match holds a score, with the word "Table" calling', async ({
  page,
}) => {
  await visit(page)
  const table = toggle(page).getByRole('button', { name: 'Table' })

  expect(await standings(page)).toEqual(['- Player 1 0', '- Player 2 0'])
  expect(spread(await boxes(page))).toBeLessThan(1)
  expect(await covered(page)).toEqual([])
  await expect(table).toHaveCSS('animation-name', 'dock-call')
  await page.waitForTimeout(3600)
  await drawnTogether(page, false)

  await toTable(page)
  await enter(page, 'Player 2', 1, 5)
  // The score pad lies over the toggle.
  await leaveScores(page)
  await toWindow(page, 'Scoreboard')

  await expect(table).not.toHaveAttribute('data-call')
  await expect.poll(() => standings(page)).toEqual(['1 Player 2 5', '2 Player 1 0'])
})

test('draws the first visit before the application has loaded, but not where something else belongs', async ({
  page,
}) => {
  await page.route('**/_next/static/**/*.js', (route) => route.abort())

  await page.goto('/')
  await expect(page.getByText('Player 1', { exact: true })).toBeVisible()
  await expect(button(page, 'Table')).toBeVisible()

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

test('scrolls sideways rather than squeezing the blocks when zoomed past what fits', async ({
  page,
}) => {
  test.skip(test.info().project.name !== 'phone', 'A phone zoomed to 200 percent')
  // Zoomed to 200 percent, a 390 by 844 screen is this many CSS pixels.
  await page.setViewportSize({ width: 195, height: 422 })
  await seed(page, EIGHT)
  await visit(page)

  const [smallest, hidden] = await page
    .locator('[data-blocks]')
    .evaluate((list) => [
      Math.min(...[...list.children].map((block) => block.getBoundingClientRect().width)),
      list.scrollWidth - list.clientWidth,
    ])
  expect(smallest).toBeGreaterThanOrEqual(32)
  expect(hidden).toBeGreaterThan(0)
  await blocks(page).last().scrollIntoViewIfNeeded()
  await expect(blocks(page).last()).toBeInViewport({ ratio: 1 })
})
