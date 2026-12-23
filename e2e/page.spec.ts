import { expect, type Page, test } from '@playwright/test'

const MODES = {
  light: { background: [235, 231, 223], bars: '#ebe7df', logo: '/logo/salip_black.svg' },
  dark: { background: [18, 14, 12], bars: '#120e0c', logo: '/logo/salip_white.svg' },
}

/** Everything the page reports as broken, a blocked resource and a hydration error included. */
function errorsOf(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  return errors
}

/** The page's background in sRGB, whatever colour space the browser reports it in. */
const backgroundOf = (page: Page) =>
  page.evaluate(() => {
    const context = document.createElement('canvas').getContext('2d')!
    context.fillStyle = getComputedStyle(document.body).backgroundColor
    context.fillRect(0, 0, 1, 1)
    return [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)]
  })

const loaded = (page: Page, family: string) =>
  page.evaluate(
    (name) => [...document.fonts].some((f) => f.family.includes(name) && f.status === 'loaded'),
    family,
  )

test('answers in its own typeface, the name of the application in another', async ({ page }) => {
  const errors = errorsOf(page)

  const response = await page.goto('/')

  expect(response?.status()).toBe(200)
  await expect(page).toHaveTitle('Salip | Live Scoreboard')
  await expect(page.getByRole('heading', { name: 'Salip' })).toBeAttached()
  await expect.poll(() => loaded(page, 'Archivo')).toBe(true)

  // The one place with the name in letters.
  await page.goto('/s/zzzzz-zzzzz')
  const logo = page.locator('img:visible')
  await expect
    .poll(() => logo.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0)
  await expect.poll(() => loaded(page, 'Antonio')).toBe(true)
  expect(errors).toEqual([])
})

// Light on a first visit whatever the device prefers; a `system` stored before counts as light.
const CASES = [
  { stored: null, system: 'light', shows: 'light' },
  { stored: null, system: 'dark', shows: 'light' },
  { stored: 'system', system: 'dark', shows: 'light' },
  { stored: 'dark', system: 'light', shows: 'dark' },
  { stored: 'light', system: 'dark', shows: 'light' },
] as const

for (const { stored, system, shows } of CASES) {
  test(`shows ${shows} with ${stored ?? 'nothing'} stored on a ${system} system`, async ({
    page,
  }) => {
    const errors = errorsOf(page)
    await page.emulateMedia({ colorScheme: system })
    await page.addInitScript((mode) => {
      if (mode) localStorage.setItem('salip.theme', mode)
      // What <html> says once <body> exists, before anything of it is painted.
      new MutationObserver((_, observer) => {
        if (!document.body) return
        Object.assign(window, { themeAtBody: document.documentElement.dataset.theme ?? null })
        observer.disconnect()
      }).observe(document, { childList: true, subtree: true })
    }, stored)

    await page.goto('/', { waitUntil: 'networkidle' })

    expect(await page.evaluate(() => (window as { themeAtBody?: string }).themeAtBody)).toBe(
      stored === 'dark' ? 'dark' : null,
    )
    const expected = MODES[shows]
    const background = await backgroundOf(page)
    background.forEach((channel, i) =>
      expect(Math.abs(channel - expected.background[i])).toBeLessThanOrEqual(2),
    )
    // The browser takes the first theme-color tag whose media query matches.
    const bars = await page.evaluate(
      () =>
        [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].find(
          (meta) => !meta.media || matchMedia(meta.media).matches,
        )?.content,
    )
    expect(bars).toBe(expected.bars)
    await page.goto('/s/zzzzz-zzzzz')
    await expect(page.locator('img:visible')).toHaveAttribute('src', expected.logo)
    expect(errors).toEqual([])
  })
}

test('sends the security headers', async ({ request }) => {
  const response = await request.get('/')

  expect(response.headers()['content-security-policy']).toBe(
    "default-src 'self'; script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  )
})

test('serves the manifest and every icon that it and the page name', async ({ page, request }) => {
  await page.goto('/')
  const link = await page.locator('link[rel="manifest"]').getAttribute('href')
  const manifest = await (await request.get(link!)).json()

  expect(manifest).toMatchObject({ name: 'Salip', display: 'standalone', start_url: '/' })
  const icons: { src: string; sizes: string; purpose?: string }[] = manifest.icons
  expect(icons.map((icon) => [icon.sizes, icon.purpose ?? 'any'])).toEqual([
    ['192x192', 'any'],
    ['512x512', 'any'],
    ['512x512', 'maskable'],
  ])
  for (const icon of icons) {
    const response = await request.get(icon.src)
    expect(response.headers()['content-type']).toBe('image/png')
    const png = await response.body()
    expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(icon.sizes)
  }

  const named = await page
    .locator('link[rel="icon"], link[rel="apple-touch-icon"]')
    .evaluateAll((links) => links.map((l) => l.getAttribute('href')!))
  // favicon.ico, the SVG favicon, and the iOS icon.
  expect(named).toHaveLength(3)
  const preview = new URL(
    (await page.locator('meta[property="og:image"]').getAttribute('content'))!,
  )
  expect(preview.origin).toBe('https://salip.piloo.site')
  for (const url of [...named, preview.pathname + preview.search, '/favicon.ico']) {
    const response = await request.get(url)
    expect(response.status(), url).toBe(200)
    expect(response.headers()['content-type'], url).toMatch(/^image\//)
  }
})
