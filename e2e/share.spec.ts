import { type Browser, expect, type Page, test } from '@playwright/test'
import { encode } from 'uqr'
import {
  act,
  address,
  button,
  blocks,
  card,
  closeCard,
  enter,
  errorsOf,
  leaveScores,
  openCard,
  openTable,
  part,
  ready,
  seed,
  standings,
  stay,
} from './support'

/** Another device: a browser of its own, of the same size. */
async function device(browser: Browser) {
  const context = await browser.newContext({ extraHTTPHeaders: address() })
  const page = await context.newPage()
  return { context, page, errors: errorsOf(page) }
}

const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true })
const announced = (page: Page) => page.getByTestId('board-announcement')

/** Losing the connection is what these tests do, and the browser says so in its console. */
const unexpected = (errors: string[]) =>
  errors.filter((error) => !error.includes('ERR_INTERNET_DISCONNECTED'))

/** What the Share card says of the share. */
const says = (page: Page, state: 'Live' | 'Reconnecting') =>
  expect(card(page, 'Share').getByText(state, { exact: true })).toBeVisible()

/** Opens the Share card, starts, and leaves it open. */
async function start(page: Page) {
  await openCard(page, 'Share')
  await act(page, 'button', 'Start sharing')
  await says(page, 'Live')
  // Shown without the scheme.
  return `http://${await page.getByTestId('share-link').textContent()}`
}

/** The dark modules of the drawn QR code, and of the code that holds `link`, as "x,y". */
async function modules(page: Page, link: string) {
  // One path to a row, so that the code can build up row by row.
  const path = await page
    .locator('.qr-code path')
    .evaluateAll((rows) => rows.map((row) => row.getAttribute('d')).join(''))
  const drawn = [...path.matchAll(/M(\d+) (\d+)/g)].map(([, x, y]) => `${x},${y}`)
  const held = encode(link, { ecc: 'M', border: 4 }).data.flatMap((row, y) =>
    row.flatMap((dark, x) => (dark ? [`${x},${y}`] : [])),
  )
  return { drawn: drawn.sort(), held: held.sort() }
}

const inkOf = (page: Page) =>
  page
    .locator('.qr-code')
    .evaluate((code) =>
      ['rect', 'path'].map((part) => getComputedStyle(code.querySelector(part)!).fill),
    )

test.beforeEach(({ page }) => page.setExtraHTTPHeaders(address()))

test('a share is watched live on another device, until it is stopped', async ({
  page,
  context,
  browser,
}) => {
  const errors = errorsOf(page)
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await seed(page, [
    ['Raka', 20],
    ['Dina', 10],
  ])
  await stay(page)
  await openTable(page)

  const link = await start(page)
  expect(link).toMatch(/\/s\/[0-9a-z]{5}-[0-9a-z]{5}$/)
  const code = await modules(page, link)
  expect(code.drawn).toEqual(code.held)
  // Black on white in both theme modes.
  const ink = await inkOf(page)
  await page.emulateMedia({ colorScheme: 'dark' })
  expect(await inkOf(page)).toEqual(ink)
  await act(page, 'button', 'Copy link')
  await expect(page.getByText('Link copied.')).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link)
  // With the card closed, the bar says it.
  await closeCard(page, 'Share')
  await expect(part(page, 'Share')).toHaveAccessibleName('Share Live')

  const viewer = await device(browser)
  await viewer.page.goto(link)
  await expect.poll(() => standings(viewer.page)).toEqual(['1 Raka 20', '2 Dina 10'])
  await expect(viewer.page).toHaveTitle('Scoreboard | Salip')
  await expect(heading(viewer.page, 'Shared Scoreboard')).toBeAttached()
  // Nothing on it changes anything: a viewer chooses only how it is shown.
  await expect(viewer.page.getByRole('button')).toHaveCount(2)
  await expect(button(viewer.page, 'Fullscreen')).toBeVisible()
  await expect(button(viewer.page, 'Switch to dark')).toBeVisible()
  await expect(viewer.page.getByRole('link')).toHaveCount(0)

  await enter(page, 'Dina', 2, 30)
  await leaveScores(page)
  await expect(announced(viewer.page)).toHaveText('Dina leads with 40. Raka 20.')
  expect(await standings(viewer.page)).toEqual(['1 Dina 40', '2 Raka 20'])

  await page.getByRole('textbox', { name: 'Name of player 1' }).fill('Saka')
  await expect.poll(() => standings(viewer.page)).toEqual(['1 Dina 40', '2 Saka 20'])

  // The share goes on after a reload, under the same link.
  await page.reload()
  await ready(page)
  await openCard(page, 'Share')
  await says(page, 'Live')
  await closeCard(page, 'Share')
  await enter(page, 'Saka', 3, 50)
  await leaveScores(page)
  await expect.poll(() => standings(viewer.page)).toEqual(['1 Saka 70', '2 Dina 40'])

  // The viewer loses the connection, keeps the last standings, and catches up.
  await viewer.context.setOffline(true)
  const reconnecting = viewer.page.getByText('Reconnecting', { exact: true })
  await expect(reconnecting).toBeVisible()
  await enter(page, 'Dina', 3, 60)
  await leaveScores(page)
  expect(await standings(viewer.page)).toEqual(['1 Saka 70', '2 Dina 40'])
  await viewer.context.setOffline(false)
  await expect
    .poll(() => standings(viewer.page), { timeout: 10_000 })
    .toEqual(['1 Dina 100', '2 Saka 70'])
  await expect(reconnecting).toHaveCount(0)

  // So does the operator.
  await openCard(page, 'Share')
  await context.setOffline(true)
  await says(page, 'Reconnecting')
  await context.setOffline(false)
  await says(page, 'Live')

  // Typed by hand, in capitals and without the hyphen.
  const typed = await device(browser)
  await typed.page.goto(`/S/${link.split('/s/')[1].replace('-', '').toUpperCase()}`)
  await expect.poll(() => standings(typed.page)).toEqual(['1 Dina 100', '2 Saka 70'])

  await act(page, 'button', 'Stop sharing')
  await expect(button(page, 'Start sharing')).toBeVisible()
  // The code leaves as it came, and is gone.
  await expect(page.locator('.qr-code')).toHaveCount(0)
  for (const watching of [viewer, typed]) {
    await expect(heading(watching.page, 'Sharing ended')).toBeVisible()
    await expect(blocks(watching.page)).toHaveCount(0)
  }
  // The link never works again, and a new share has another.
  await viewer.page.reload()
  await expect(heading(viewer.page, 'Not live')).toBeVisible()
  await act(page, 'button', 'Start sharing')
  await says(page, 'Live')
  expect(`http://${await page.getByTestId('share-link').textContent()}`).not.toBe(link)

  expect(unexpected(errors)).toEqual([])
  expect(unexpected(viewer.errors)).toEqual([])
  expect(typed.errors).toEqual([])
  await viewer.context.close()
  await typed.context.close()
})

test('a match is shared before it has a score', async ({ page, browser }) => {
  await openTable(page)

  const link = await start(page)
  const viewer = await device(browser)
  await viewer.page.goto(link)

  await expect.poll(() => standings(viewer.page)).toEqual(['- Player 1 0', '- Player 2 0'])
  await viewer.context.close()
})

test('a link that shows nothing says so, and tells nobody where it was', async ({ page }) => {
  const errors = errorsOf(page)

  const response = await page.goto('/s/zzzzz-zzzzz')

  expect(response?.headers()['referrer-policy']).toBe('no-referrer')
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
  await expect(page).toHaveTitle('Scoreboard | Salip')
  await expect(heading(page, 'Not live')).toBeVisible()
  await expect(page.getByRole('button')).toHaveCount(0)
  await expect(page.getByRole('link')).toHaveCount(0)
  expect(errors).toEqual([])
})
