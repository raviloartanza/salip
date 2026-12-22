import { type BrowserContext, expect, type Page, test } from '@playwright/test'
import { act, enter, errorsOf, leaveScores, ready, visit } from './support'

/** A stored match of players named after their scores, round by round. */
const stored = (rows: Record<string, number[]>) =>
  JSON.stringify({
    version: 1,
    name: 'Friday final',
    winRule: 'highest',
    status: 'live',
    roundCount: 20,
    players: Object.entries(rows).map(([name, scores]) => ({
      id: name,
      name,
      scores: Array.from({ length: 20 }, (_, round) => scores[round] ?? null),
    })),
  })

const seed = (page: Page, rows: Record<string, number[]>) =>
  page.addInitScript((match) => {
    if (!localStorage.getItem('salip.match')) localStorage.setItem('salip.match', match)
  }, stored(rows))

const laneList = (page: Page) => page.locator('.lanes-list > [data-lane]')

/** The lanes as they stand: rank, name, total. */
const lanes = (page: Page) =>
  laneList(page).evaluateAll((all) =>
    all.map((lane) => {
      const text = (part: string) => lane.querySelector(`[data-${part}]`)!.textContent!
      return `${text('rank').match(/\d+/)?.[0] ?? '-'} ${text('name')} ${text('total')}`
    }),
  )

/** No motion is running: none of a settle or of Grid start, and no slab of the Shutter. */
const still = (page: Page) => expect(page.locator('[data-motion], [data-slab]')).toHaveCount(0)

/** Keep what kinds of motion the page has played, and every lane that was moved. */
const record = (page: Page) =>
  page.addInitScript(() => {
    const seen = { played: new Set<string>(), moved: 0 }
    Object.assign(window, { seen })
    new MutationObserver((changes) => {
      for (const { target, attributeName } of changes) {
        const element = target as HTMLElement
        if (attributeName === 'data-motion' && element.dataset.motion) {
          seen.played.add(element.dataset.motion)
        }
        if (attributeName === 'style' && element.classList.contains('lane')) {
          if (element.style.transform) seen.moved++
        }
      }
    }).observe(document, {
      subtree: true,
      attributes: true,
      attributeFilter: ['data-motion', 'style'],
    })
  })

const played = (page: Page) =>
  page.evaluate(() => [...(window as unknown as { seen: { played: Set<string> } }).seen.played])

const moved = (page: Page) =>
  page.evaluate(() => (window as unknown as { seen: { moved: number } }).seen.moved)

/** What the motion may have left on a lane. Nothing, once it has ended. */
const leftovers = (page: Page) =>
  laneList(page).evaluateAll((all) =>
    all
      .flatMap((lane) => [lane, ...lane.querySelectorAll<HTMLElement>('*')])
      .map((element) => element.getAttribute('style') ?? '')
      .filter((style) => /transform|clip-path|z-index|--(room|top|h|back|foot|grow|wipe):/.test(style)),
  )

/** A second tab on the Table, which is how a settle reaches a Scoreboard that stays in view. */
async function operator(context: BrowserContext) {
  const page = await context.newPage()
  await visit(page)
  return page
}

const ROUND_1 = { Raka: [20], Dina: [10], Bimo: [5] }

test('plays a round entered on the Table once the Scoreboard is shown', async ({ page }) => {
  const errors = errorsOf(page)
  await record(page)
  await seed(page, ROUND_1)
  await visit(page)

  await act(page, 'button', 'Scoreboard')
  await expect.poll(() => lanes(page)).toEqual(['1 Raka 20', '2 Dina 10', '3 Bimo 5'])
  await expect(page.getByRole('heading', { name: 'Friday final' })).toBeVisible()
  await expect(page.getByText('Round 01/20')).toBeVisible()
  await still(page)
  expect(await played(page)).toEqual(['enter'])
  await expect(page).toHaveURL(/#scoreboard$/)

  await act(page, 'button', 'Table')
  await still(page)
  await enter(page, 'Dina', 2, 30)
  // Switching leaves the score, which settles the round.
  await act(page, 'button', 'Scoreboard')

  await expect.poll(() => played(page)).toContain('settle')
  await still(page)
  expect(await lanes(page)).toEqual(['1 Dina 40', '2 Raka 20', '3 Bimo 5'])
  const tops = await laneList(page).evaluateAll((all) =>
    all.map((lane) => lane.getBoundingClientRect().top),
  )
  expect(tops).toEqual([...tops].sort((a, b) => a - b))
  await expect(laneList(page).first()).toContainText('Leader')
  await expect(laneList(page).first()).toHaveAttribute('data-wide')
  await expect(laneList(page).nth(1)).not.toHaveAttribute('data-wide')
  expect(await leftovers(page)).toEqual([])
  expect(errors).toEqual([])
})

test('plays what another tab settles, announces it, and ends right when two come at once', async ({
  page,
  context,
}) => {
  const errors = errorsOf(page)
  await record(page)
  await seed(page, ROUND_1)
  await visit(page, '/#scoreboard')
  await still(page)
  const table = await operator(context)

  await enter(table, 'Bimo', 2, 50)
  await leaveScores(table)

  await expect(page.getByTestId('board-announcement')).toHaveText(
    'Round 2. Bimo leads with 55. Raka 20. Dina 10.',
  )
  await expect.poll(() => played(page)).toContain('settle')
  await still(page)
  expect(await lanes(page)).toEqual(['1 Bimo 55', '2 Raka 20', '3 Dina 10'])
  expect(await moved(page)).toBeGreaterThan(0)

  // Two settles, the second while the first still plays.
  await enter(table, 'Dina', 2, 60)
  await leaveScores(table)
  await enter(table, 'Raka', 2, 80)
  await leaveScores(table)

  await expect.poll(() => lanes(page)).toEqual(['1 Raka 100', '2 Dina 70', '3 Bimo 55'])
  await still(page)
  expect(await lanes(page)).toEqual(['1 Raka 100', '2 Dina 70', '3 Bimo 55'])
  expect(await leftovers(page)).toEqual([])
  expect(errors).toEqual([])
})

test('leaves the right standings when the panel is left in the middle of a settle', async ({
  page,
}) => {
  const errors = errorsOf(page)
  await seed(page, ROUND_1)
  await visit(page, '/#scoreboard')
  await still(page)
  await act(page, 'button', 'Table')
  await still(page)
  await enter(page, 'Bimo', 2, 50)

  await act(page, 'button', 'Scoreboard')
  await act(page, 'button', 'Table')
  await act(page, 'button', 'Scoreboard')

  await still(page)
  await expect.poll(() => lanes(page)).toEqual(['1 Bimo 55', '2 Raka 20', '3 Dina 10'])
  expect(await leftovers(page)).toEqual([])
  expect(errors).toEqual([])
})

test('draws every lane at the length of its gap, and the leader to both edges', async ({ page }) => {
  await seed(page, { Raka: [100], Dina: [50], Bimo: [0] })
  await visit(page, '/#scoreboard')
  await still(page)
  const width = page.viewportSize()!.width
  const shortest = { laptop: 0.58, tablet: 0.62, phone: 0.7 }[test.info().project.name]!

  const [leader, middle, last] = await laneList(page).evaluateAll((all) =>
    all.map((lane) => ({
      left: lane.getBoundingClientRect().left,
      width: lane.clientWidth,
      length: lane.querySelector<HTMLElement>('.lane-content')!.offsetWidth,
    })),
  )

  expect(leader.left).toBe(0)
  expect(leader.width).toBe(width)
  expect(leader.length).toBeGreaterThanOrEqual(width)
  expect(last.length / last.width).toBeCloseTo(shortest, 2)
  expect(middle.length / middle.width).toBeCloseTo((1 + shortest) / 2, 2)
})

test('shows a tie as one rank, with a lane of the leader for each', async ({ page }) => {
  await seed(page, { Raka: [20], Dina: [20], Bimo: [5] })
  await visit(page, '/#scoreboard')
  await still(page)

  expect(await lanes(page)).toEqual(['1 Raka 20', '1 Dina 20', '3 Bimo 5'])
  await expect(page.locator('.lane[data-wide]')).toHaveCount(2)
})

test('shows 16 players without scrolling', async ({ page }) => {
  const errors = errorsOf(page)
  await seed(
    page,
    Object.fromEntries(Array.from({ length: 16 }, (_, i) => [`Team ${i + 1}`, [160 - i * 10]])),
  )
  await visit(page, '/#scoreboard')
  await still(page)
  const { height } = page.viewportSize()!

  await expect(laneList(page)).toHaveCount(16)
  for (const lane of await laneList(page).all()) await expect(lane).toBeInViewport({ ratio: 1 })
  const scrolls = await page.evaluate(() => [
    document.documentElement.scrollHeight,
    document.querySelector('.lanes-list')!.scrollHeight -
      document.querySelector('.lanes-list')!.clientHeight,
  ])
  expect(scrolls).toEqual([height, 0])
  expect(errors).toEqual([])
})

test('keeps totals readable across a room for 8 players on a laptop', async ({ page }) => {
  test.skip(test.info().project.name !== 'laptop', 'NFR-07 is about a laptop')
  await seed(
    page,
    Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`Team ${i + 1}`, [80 - i * 10]])),
  )
  await visit(page, '/#scoreboard')
  await still(page)

  const sizes = await page
    .locator('.lane [data-total]')
    .evaluateAll((all) => all.map((total) => parseFloat(getComputedStyle(total).fontSize)))

  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(56)
})

test('keeps the chosen panel through a reload and the back button', async ({ page }) => {
  await seed(page, ROUND_1)
  await visit(page)
  await act(page, 'button', 'Scoreboard')
  await still(page)

  await page.reload()
  await ready(page)

  await expect(page.getByRole('main', { name: 'Scoreboard' })).toBeVisible()
  await expect(page.getByRole('table')).toBeHidden()

  await page.goBack()

  await expect(page.getByRole('table')).toBeVisible()
  await expect(page.getByRole('main', { name: 'Scoreboard' })).toBeHidden()
})

test('moves nothing once reduced motion is asked for, also while the page is open', async ({
  page,
  context,
}) => {
  await record(page)
  await seed(page, ROUND_1)
  await visit(page, '/#scoreboard')
  await still(page)
  const stripes = () =>
    page.evaluate(
      () =>
        document.getAnimations().filter((animation) => {
          const effect = animation.effect as KeyframeEffect
          return effect.target?.classList.contains('lane-stripes')
        }).length,
    )
  // The stripes stand still on a phone in any case.
  if (test.info().project.name !== 'phone') expect(await stripes()).toBeGreaterThan(0)
  const table = await operator(context)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  const before = await moved(page)
  await expect.poll(stripes).toBe(0)
  await enter(table, 'Bimo', 2, 50)
  await leaveScores(table)

  await expect.poll(() => lanes(page)).toEqual(['1 Bimo 55', '2 Raka 20', '3 Dina 10'])
  await still(page)
  expect(await moved(page)).toBe(before)

  // Switching panels only fades.
  await act(page, 'button', 'Table')
  await expect(page.locator('[data-slab]:visible')).toHaveCount(0)
  await still(page)
  await expect(page.getByRole('table')).toBeVisible()
})

test('shows the Scoreboard at once when the switch comes before the motion', async ({ page }) => {
  const errors = errorsOf(page)
  await seed(page, ROUND_1)
  // The browser is never idle, so the motion is fetched only when the Scoreboard asks for it.
  await page.addInitScript(() => void (window.requestIdleCallback = () => 0))
  await visit(page)
  // What is asked for from here on never arrives.
  await page.route('**/_next/static/**/*.js', () => {})

  await act(page, 'button', 'Scoreboard')

  await expect(page.locator('[data-slab]')).toHaveCount(0)
  await expect(page.getByRole('main', { name: 'Scoreboard' })).toBeVisible()
  await expect.poll(() => lanes(page)).toEqual(['1 Raka 20', '2 Dina 10', '3 Bimo 5'])
  await still(page)
  expect(errors).toEqual([])
})

test('draws the header of a first visit to the Scoreboard before the application has loaded', async ({
  page,
}) => {
  await page.route('**/_next/static/**/*.js', (route) => route.abort())

  await page.goto('/#scoreboard')

  await expect(page.getByText('Untitled match', { exact: true })).toBeVisible()
  await expect(page.getByText('Name the match and players, then enter round 1.')).toBeHidden()

  // A stored match is another one, so nothing stands in for it.
  await page.evaluate(() => localStorage.setItem('salip.match', '{}'))
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Salip' })).toBeAttached()
  await expect(page.getByText('Untitled match', { exact: true })).toBeHidden()
})

test('scrolls rather than shrinking the lanes when zoomed past what fits', async ({ page }) => {
  test.skip(test.info().project.name !== 'laptop', 'A laptop zoomed to 200 percent')
  // Zoomed to 200 percent, a 1440 by 900 screen is this many CSS pixels.
  await page.setViewportSize({ width: 720, height: 450 })
  await seed(
    page,
    Object.fromEntries(Array.from({ length: 16 }, (_, i) => [`Team ${i + 1}`, [160 - i * 10]])),
  )
  await visit(page, '/#scoreboard')
  await still(page)

  const [smallest, hidden] = await page
    .locator('.lanes-list')
    .evaluate((list) => [
      Math.min(...[...list.children].map((lane) => lane.clientHeight)),
      list.scrollHeight - list.clientHeight,
    ])
  expect(smallest).toBeGreaterThanOrEqual(32)
  expect(hidden).toBeGreaterThan(0)
  await laneList(page).last().scrollIntoViewIfNeeded()
  await expect(laneList(page).last()).toBeInViewport({ ratio: 1 })
})
