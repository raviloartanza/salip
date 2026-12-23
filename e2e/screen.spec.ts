import { type Browser, expect, type Page, test } from '@playwright/test'
import {
  act,
  address,
  button,
  cell,
  columns,
  covered,
  errorsOf,
  openTable,
  panel,
  risen,
  seed,
  stir,
  toWindow,
  visit,
} from './support'

const navbar = (page: Page) => page.getByRole('navigation', { name: 'Windows' })
const exit = (page: Page) => button(page, 'Exit fullscreen')

/** The mode that is drawn: the colour of the page's background tells dark from light. */
const lightness = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.createElement('canvas').getContext('2d')!
    canvas.fillStyle = getComputedStyle(document.body).backgroundColor
    canvas.fillRect(0, 0, 1, 1)
    const [red, green, blue] = canvas.getImageData(0, 0, 1, 1).data
    return (red + green + blue) / 3 > 128 ? 'light' : 'dark'
  })

/** From the Display panel. */
async function fillScreen(page: Page) {
  await panel(page, 'Display')
  await act(page, 'button', 'Fullscreen')
}

/** Without the Fullscreen API, as on an iPhone. */
const withoutFullscreen = () => {
  delete (Element.prototype as { requestFullscreen?: unknown }).requestFullscreen
  delete (Element.prototype as { webkitRequestFullscreen?: unknown }).webkitRequestFullscreen
  for (const key of ['fullscreenEnabled', 'webkitFullscreenEnabled']) {
    Object.defineProperty(Document.prototype, key, { configurable: true, get: () => false })
  }
}

test.use({ colorScheme: 'dark' })

test('changes the theme mode at once, in other tabs too, and remembers it', async ({
  page,
  context,
}) => {
  const errors = errorsOf(page)
  await openTable(page)
  const other = await context.newPage()
  await visit(other)
  await page.bringToFront()
  expect(await lightness(page)).toBe('dark')

  const mode = (name: string) => page.getByRole('radio', { name, exact: true })
  await panel(page, 'Display')
  await expect(mode('System')).toBeChecked()
  await act(page, 'radio', 'Light')

  await expect(mode('Light')).toBeChecked()
  expect(await lightness(page)).toBe('light')
  await expect.poll(() => lightness(other)).toBe('light')

  await page.reload()
  await expect.poll(() => lightness(page)).toBe('light')
  await panel(page, 'Display')
  await act(page, 'radio', 'System')
  expect(await lightness(page)).toBe('dark')
  await expect.poll(() => lightness(other)).toBe('dark')
  expect(errors).toEqual([])
})

test('fills the screen, and the navbar holds Exit while it leaves and returns', async ({
  page,
}) => {
  const errors = errorsOf(page)
  await seed(page, [
    ['Raka', 20],
    ['Dina', 10],
  ])
  await openTable(page)

  await fillScreen(page)

  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true)
  await expect(exit(page)).toBeInViewport()
  await toWindow(page, 'Scoreboard')
  await expect(columns(page)).toHaveCount(2)
  await expect(navbar(page)).not.toBeInViewport({ timeout: 6000 })
  await expect(exit(page)).not.toBeInViewport()
  await stir(page)
  await expect(exit(page)).toBeInViewport()
  await act(page, 'button', 'Exit fullscreen')

  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false)
  await expect(exit(page)).toHaveCount(0)
  expect(errors).toEqual([])
})

test('opens the clean view where the browser has no fullscreen for a page', async ({ page }) => {
  const errors = errorsOf(page)
  await page.addInitScript(withoutFullscreen)
  await openTable(page)

  await fillScreen(page)

  await expect(exit(page)).toBeInViewport()
  expect(await page.evaluate(() => !!document.fullscreenElement)).toBe(false)
  // The Table keeps working, the score pad included.
  await panel(page, 'Table')
  await act(page, 'textbox', 'Player 1, round 1')
  if (test.info().project.name === 'laptop') await page.keyboard.type('7')
  else {
    const pad = page.getByRole('group', { name: 'Score pad' })
    await expect(pad).toBeInViewport({ ratio: 1 })
    await pad.getByRole('button', { name: '7', exact: true }).tap()
    await pad.getByRole('button', { name: 'Done' }).tap()
  }
  await expect(cell(page, 'Player 1', 1)).toHaveValue('7')

  await act(page, 'button', 'Exit fullscreen')

  await expect(exit(page)).toHaveCount(0)
  expect(errors).toEqual([])
})

/** A share of a match with a score, and the link to it. */
async function share(page: Page) {
  await page.setExtraHTTPHeaders(address())
  await seed(page, [
    ['Raka', 20],
    ['Dina', 10],
  ])
  await openTable(page)
  await panel(page, 'Display')
  await act(page, 'button', 'Start sharing')
  await expect(page.getByText('Live', { exact: true })).toBeVisible()
  return `http://${await page.getByTestId('share-link').textContent()}`
}

async function viewer(browser: Browser) {
  const context = await browser.newContext({ extraHTTPHeaders: address(), colorScheme: 'dark' })
  const page = await context.newPage()
  return { context, page, errors: errorsOf(page) }
}

test('gives a viewer fullscreen and the theme mode, and nothing else', async ({
  page,
  browser,
}) => {
  const link = await share(page)
  const watching = await viewer(browser)
  await watching.page.goto(link)
  await expect(columns(watching.page)).toHaveCount(2)
  await expect(watching.page.getByRole('button')).toHaveCount(2)
  await expect(watching.page.getByRole('link')).toHaveCount(0)
  await risen(watching.page)
  expect(await covered(watching.page)).toEqual([])

  await stir(watching.page)
  await act(watching.page, 'button', 'Theme')
  await act(watching.page, 'radio', 'Light')
  expect(await lightness(watching.page)).toBe('light')
  await watching.page.keyboard.press('Escape')

  await stir(watching.page)
  await act(watching.page, 'button', 'Fullscreen')
  await expect.poll(() => watching.page.evaluate(() => !!document.fullscreenElement)).toBe(true)
  await stir(watching.page)
  await act(watching.page, 'button', 'Exit fullscreen')
  await expect.poll(() => watching.page.evaluate(() => !!document.fullscreenElement)).toBe(false)
  // It is this device's alone.
  expect(await lightness(page)).toBe('dark')

  expect(watching.errors).toEqual([])
  await watching.context.close()
})

test('gives a way back on the shared page where the browser has no button for it', async ({
  page,
}) => {
  const link = await share(page)
  await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { get: () => true }))
  const back = page.getByRole('link', { name: 'Back to Salip' })

  await page.goto(link)
  await expect(columns(page)).toHaveCount(2)
  await stir(page)
  await back.click()
  // The window that was in view.
  await expect(page.getByRole('table')).toBeVisible()

  await page.goto(new URL('/s/zzzzz-zzzzz', link).href)
  await expect(page.getByRole('heading', { level: 2 })).toBeVisible()
  await expect(back).toBeVisible()
})
