import { type Browser, expect, type Page, test } from '@playwright/test'
import { act, errorsOf, laneList, still, visit } from './support'

/** The limits count by address, and every test of every size runs against the one server. */
const address = () => ({
  'CF-Connecting-IP': `10.${crypto.getRandomValues(new Uint8Array(3)).join('.')}`,
})

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const isPhone = () => test.info().project.name === 'phone'

/** The mode that is drawn: the colour of the page's background tells dark from light. */
const lightness = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.createElement('canvas').getContext('2d')!
    canvas.fillStyle = getComputedStyle(document.body).backgroundColor
    canvas.fillRect(0, 0, 1, 1)
    const [red, green, blue] = canvas.getImageData(0, 0, 1, 1).data
    return (red + green + blue) / 3 > 128 ? 'light' : 'dark'
  })

async function openMenu(page: Page) {
  await act(page, 'button', 'Menu')
}

/** From the top bar, and on a phone from the menu. */
async function fillScreen(page: Page) {
  if (isPhone()) await openMenu(page)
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
  await visit(page)
  const other = await context.newPage()
  await visit(other)
  await page.bringToFront()
  expect(await lightness(page)).toBe('dark')

  await openMenu(page)
  await expect(button(page, 'System')).toHaveAttribute('aria-pressed', 'true')
  await act(page, 'button', 'Light')

  await expect(button(page, 'Light')).toHaveAttribute('aria-pressed', 'true')
  expect(await lightness(page)).toBe('light')
  await expect.poll(() => lightness(other)).toBe('light')

  await page.reload()
  await expect.poll(() => lightness(page)).toBe('light')
  await openMenu(page)
  await act(page, 'button', 'System')
  expect(await lightness(page)).toBe('dark')
  await expect.poll(() => lightness(other)).toBe('dark')
  expect(errors).toEqual([])
})

test('fills the screen with a panel, and Exit brings the bars back', async ({ page }) => {
  const errors = errorsOf(page)
  await visit(page, '/#scoreboard')
  await still(page)
  const matchName = page.getByRole('textbox', { name: 'Match name' })

  await fillScreen(page)

  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true)
  await expect(matchName).toBeHidden()
  await expect(laneList(page)).toHaveCount(2)
  const exit = button(page, 'Exit fullscreen')
  await expect(exit).toHaveCSS('opacity', '1')
  // It leaves after 3 seconds, and a tap brings it back.
  await expect(exit).toHaveCSS('opacity', '0', { timeout: 6000 })
  await page.mouse.click(40, 400)
  await expect(exit).toHaveCSS('opacity', '1')
  await exit.click()

  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false)
  await expect(matchName).toBeVisible()
  await expect(exit).toHaveCount(0)
  expect(errors).toEqual([])
})

test('opens the clean view where the browser has no fullscreen for a page', async ({ page }) => {
  const errors = errorsOf(page)
  await page.addInitScript(withoutFullscreen)
  await visit(page)

  await fillScreen(page)

  await expect(page.getByRole('textbox', { name: 'Match name' })).toBeHidden()
  expect(await page.evaluate(() => !!document.fullscreenElement)).toBe(false)
  // The Table keeps working, the score pad included.
  await act(page, 'textbox', 'Player 1, round 1')
  if (test.info().project.name === 'laptop') await page.keyboard.type('7')
  else {
    const pad = page.getByRole('group', { name: 'Score pad' })
    await expect(pad).toBeInViewport({ ratio: 1 })
    await pad.getByRole('button', { name: '7', exact: true }).tap()
    await pad.getByRole('button', { name: 'Done' }).tap()
  }
  await expect(page.getByRole('textbox', { name: 'Player 1, round 1' })).toHaveValue('7')

  await button(page, 'Exit fullscreen').dispatchEvent('click')

  await expect(page.getByRole('textbox', { name: 'Match name' })).toBeVisible()
  expect(errors).toEqual([])
})

/** A share of a first match, and the link to it. */
async function share(page: Page) {
  await page.setExtraHTTPHeaders(address())
  await visit(page)
  await act(page, 'button', 'Share')
  await act(page, 'button', 'Start sharing')
  await expect(button(page, 'Share: live')).toBeVisible()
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
  await expect(laneList(watching.page)).toHaveCount(2)
  await still(watching.page)
  await expect(watching.page.getByRole('button')).toHaveCount(2)
  await expect(watching.page.getByRole('link')).toHaveCount(0)
  // At the end of the header, clear of what it says.
  const controls = (await watching.page.locator('.shared-controls').boundingBox())!
  for (const part of ['.board-name', '.board-facts']) {
    const range = await watching.page.locator(part).evaluate((element) => {
      const contents = document.createRange()
      contents.selectNodeContents(element)
      const { left, right, top, bottom } = contents.getBoundingClientRect()
      return { left, right, top, bottom }
    })
    const clear =
      range.right <= controls.x ||
      range.top >= controls.y + controls.height ||
      range.bottom <= controls.y
    expect(clear, part).toBe(true)
  }

  await act(watching.page, 'button', 'Theme')
  await act(watching.page, 'button', 'Light')
  expect(await lightness(watching.page)).toBe('light')
  await watching.page.keyboard.press('Escape')

  await act(watching.page, 'button', 'Fullscreen')
  await expect.poll(() => watching.page.evaluate(() => !!document.fullscreenElement)).toBe(true)
  await expect(watching.page.getByRole('button')).toHaveCount(1)
  await button(watching.page, 'Exit fullscreen').dispatchEvent('click')
  await expect(watching.page.getByRole('button')).toHaveCount(2)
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
  await expect(laneList(page)).toHaveCount(2)
  await back.click()
  await expect(page.getByRole('textbox', { name: 'Match name' })).toBeVisible()

  await page.goto(new URL('/s/zzzzz-zzzzz', link).href)
  await expect(page.getByRole('heading', { level: 2 })).toBeVisible()
  await expect(back).toBeVisible()
})
