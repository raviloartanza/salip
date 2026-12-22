import { type Browser, expect, type Page, test } from '@playwright/test'
import { encode } from 'uqr'
import {
  act,
  enter,
  errorsOf,
  lanes,
  leaveScores,
  played,
  ready,
  record,
  still,
  visit,
} from './support'

/** The limits count by address, and every test of every size runs against the one server. */
const address = () => ({
  'CF-Connecting-IP': `10.${crypto.getRandomValues(new Uint8Array(3)).join('.')}`,
})

/** Another device: a browser of its own, of the same size. */
async function device(browser: Browser) {
  const context = await browser.newContext({ extraHTTPHeaders: address() })
  const page = await context.newPage()
  const errors = errorsOf(page)
  await record(page)
  return { context, page, errors }
}

const control = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true })
const announced = (page: Page) => page.getByTestId('board-announcement')

/** Losing the connection is what these tests do, and the browser says so in its console. */
const unexpected = (errors: string[]) =>
  errors.filter((error) => !error.includes('ERR_INTERNET_DISCONNECTED'))

async function start(page: Page) {
  await act(page, 'button', 'Share')
  await act(page, 'button', 'Start sharing')
  await expect(control(page, 'Share: live')).toBeVisible()
  // Shown without the scheme.
  return `http://${await page.getByTestId('share-link').textContent()}`
}

/** The dark modules of the drawn QR code, and of the code that holds `link`, as "x,y". */
async function modules(page: Page, link: string) {
  const path = (await page.locator('.qr-code path').getAttribute('d'))!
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

/** A match with a first round played, kept over a reload. */
const seed = (page: Page) =>
  page.addInitScript(() => {
    if (localStorage.getItem('salip.match')) return
    const players = Object.entries({ Raka: 20, Dina: 10 }).map(([name, first]) => ({
      id: name,
      name,
      scores: Array.from({ length: 20 }, (_, round) => (round === 0 ? first : null)),
    }))
    localStorage.setItem(
      'salip.match',
      JSON.stringify({
        version: 1,
        name: 'Friday final',
        winRule: 'highest',
        status: 'live',
        roundCount: 20,
        players,
      }),
    )
  })

test.beforeEach(({ page }) => page.setExtraHTTPHeaders(address()))

test('a share is watched live on another device, until it is stopped', async ({
  page,
  context,
  browser,
}) => {
  const errors = errorsOf(page)
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await seed(page)
  await visit(page)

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
  await act(page, 'button', 'Close')
  // The control says it while the panel is closed.
  await expect(control(page, 'Share: live')).toHaveText('Live')

  const viewer = await device(browser)
  await viewer.page.goto(link)
  await expect.poll(() => lanes(viewer.page)).toEqual(['1 Raka 20', '2 Dina 10'])
  await expect(viewer.page).toHaveTitle('Friday final | Salip')
  await expect(heading(viewer.page, 'Shared Scoreboard')).toBeAttached()
  // Grid start, when the standings first arrive.
  await expect.poll(() => played(viewer.page)).toContain('enter')
  await still(viewer.page)
  expect(await played(viewer.page)).toEqual(['enter'])
  // Nothing on it changes anything: a viewer chooses only how it is shown.
  await expect(viewer.page.getByRole('button')).toHaveCount(2)
  await expect(control(viewer.page, 'Fullscreen')).toBeVisible()
  await expect(control(viewer.page, 'Theme')).toBeVisible()
  await expect(viewer.page.getByRole('link')).toHaveCount(0)

  await enter(page, 'Dina', 2, 30)
  await leaveScores(page)
  await expect(announced(viewer.page)).toHaveText('Round 2. Dina leads with 40. Raka 20.')
  await expect.poll(() => played(viewer.page)).toContain('settle')
  await still(viewer.page)
  expect(await lanes(viewer.page)).toEqual(['1 Dina 40', '2 Raka 20'])

  await page.getByRole('textbox', { name: 'Match name' }).fill('Saturday final')
  await expect(heading(viewer.page, 'Saturday final')).toBeVisible()
  await expect(viewer.page).toHaveTitle('Saturday final | Salip')

  // The share goes on after a reload, under the same link.
  await page.reload()
  await ready(page)
  await expect(control(page, 'Share: live')).toBeVisible()
  await enter(page, 'Raka', 3, 50)
  await leaveScores(page)
  await expect.poll(() => lanes(viewer.page)).toEqual(['1 Raka 70', '2 Dina 40'])

  // The viewer loses the connection, keeps the last standings, and catches up.
  await viewer.context.setOffline(true)
  await expect(viewer.page.getByText('Reconnecting', { exact: true })).toBeVisible()
  await enter(page, 'Dina', 3, 60)
  await leaveScores(page)
  expect(await lanes(viewer.page)).toEqual(['1 Raka 70', '2 Dina 40'])
  await viewer.context.setOffline(false)
  await expect
    .poll(() => lanes(viewer.page), { timeout: 10_000 })
    .toEqual(['1 Dina 100', '2 Raka 70'])
  await expect(viewer.page.getByText('Live', { exact: true })).toBeVisible()

  // So does the operator.
  await context.setOffline(true)
  await expect(control(page, 'Share: reconnecting')).toBeVisible()
  await context.setOffline(false)
  await expect(control(page, 'Share: live')).toBeVisible()

  // Typed by hand, in capitals and without the hyphen.
  const typed = await device(browser)
  await typed.page.goto(`/S/${link.split('/s/')[1].replace('-', '').toUpperCase()}`)
  await expect.poll(() => lanes(typed.page)).toEqual(['1 Dina 100', '2 Raka 70'])

  await act(page, 'button', 'Share: live')
  await act(page, 'button', 'Stop sharing')
  await expect(control(page, 'Share')).toBeVisible()
  for (const watching of [viewer, typed]) {
    await expect(heading(watching.page, 'Sharing ended')).toBeVisible()
    await expect(watching.page.locator('[data-lane]')).toHaveCount(0)
  }
  // The link never works again, and a new share has another.
  await viewer.page.reload()
  await expect(heading(viewer.page, 'Not live')).toBeVisible()
  await act(page, 'button', 'Start sharing')
  await expect(control(page, 'Share: live')).toBeVisible()
  expect(`http://${await page.getByTestId('share-link').textContent()}`).not.toBe(link)

  expect(unexpected(errors)).toEqual([])
  expect(unexpected(viewer.errors)).toEqual([])
  expect(typed.errors).toEqual([])
  await viewer.context.close()
  await typed.context.close()
})

test('a match is shared before it has a score', async ({ page, browser }) => {
  await visit(page)

  const link = await start(page)
  const viewer = await device(browser)
  await viewer.page.goto(link)

  await expect.poll(() => lanes(viewer.page)).toEqual(['- Player 1 0', '- Player 2 0'])
  await expect(heading(viewer.page, 'Untitled match')).toBeVisible()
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
