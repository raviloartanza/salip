import { type Browser, expect, type Page, test } from '@playwright/test'
import {
  act,
  cell,
  enter,
  errorsOf,
  isTouch,
  laneList,
  lanes,
  leaveScores,
  moved,
  played,
  ready,
  record,
  still,
  visit,
} from './support'

/** A stored match of players with these totals, won in round 1. */
const stored = (totals: Record<string, number>) =>
  JSON.stringify({
    version: 1,
    name: 'Friday final',
    winRule: 'highest',
    status: 'live',
    roundCount: 20,
    players: Object.entries(totals).map(([name, total]) => ({
      id: name,
      name,
      scores: Array.from({ length: 20 }, (_, round) => (round === 0 ? total : null)),
    })),
  })

const seed = (page: Page, totals: Record<string, number>) =>
  page.addInitScript((match) => {
    if (!localStorage.getItem('salip.match')) localStorage.setItem('salip.match', match)
  }, stored(totals))

const THREE = { Raka: 130, Dina: 145, Bimo: 98 }
const SIX = { Raka: 130, Dina: 145, Bimo: 98, Sari: 40, Tono: 77, Wulan: 12 }
const SIXTEEN = Object.fromEntries(
  Array.from({ length: 16 }, (_, i) => [`Team ${i + 1}`, 160 - i * 10]),
)

const QUESTION = 'End the match? Scores are locked, and you can reopen it.'
const dialog = (page: Page) => page.getByRole('dialog')
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true })

/** The champions of the last picture, and its standings as "rank name total". */
const champions = (page: Page) =>
  page
    .locator('[data-champion]')
    .evaluateAll((all) =>
      all.map(
        (band) =>
          `${band.querySelector('[data-champion-name]')!.textContent} ${band.querySelector('[data-champion-total]')!.textContent}`,
      ),
    )

const standings = (page: Page) =>
  page
    .locator('[data-final-row]')
    .evaluateAll((all) => all.map((row) => [...row.children].map((c) => c.textContent).join(' ')))

/** The finale has played to its end, or has been skipped. */
const finished = async (page: Page, timeout = 9000) =>
  expect(page.locator('[data-motion], [data-slab]')).toHaveCount(0, { timeout })

const playing = (page: Page) => expect(page.locator('[data-motion="finale"]')).toBeAttached()

async function end(page: Page) {
  await act(page, 'button', 'End match')
  await expect(dialog(page)).toContainText(QUESTION)
  await expect(button(page, 'Keep playing')).toBeFocused()
  await dialog(page).getByRole('button', { name: 'End match' }).click()
  // The end starts once the press has been answered, and the last picture is drawn with it.
  await expect(page.locator('[data-final]')).toBeAttached()
}

/** What the finale may have left behind. Nothing, once it is over. */
const leftovers = (page: Page) =>
  page
    .locator('.board')
    .evaluate((board) =>
      [...board.querySelectorAll<HTMLElement>('.final, .final *')]
        .map((element) => element.getAttribute('style') ?? '')
        .filter((style) => /transform|clip-path|opacity|translate|visibility/.test(style)),
    )

test('a match can be ended once it holds a score', async ({ page }) => {
  await visit(page)
  await expect(button(page, 'End match')).toBeDisabled()

  await enter(page, 'Player 1', 1, 0)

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
  await record(page)
  await seed(page, THREE)
  await visit(page)

  // Raka's second round is still being written when the match ends, and counts.
  await enter(page, 'Raka', 2, 20)
  await end(page)

  await expect(page).toHaveURL(/#scoreboard$/)
  await expect.poll(() => played(page)).toContain('finale')
  await finished(page)
  expect(await champions(page)).toEqual(['Raka 150'])
  expect(await standings(page)).toEqual(['1 Raka 150', '2 Dina 145', '3 Bimo 98'])
  await expect(page.getByTestId('board-announcement')).toHaveText(
    'Final. Raka wins with 150. Dina 145. Bimo 98.',
  )
  await expect(laneList(page)).toHaveCount(0)
  expect(await leftovers(page)).toEqual([])
  await expect(button(page, 'End match')).toHaveCount(0)
  await expect(button(page, 'New match')).toBeVisible()

  // Locked, but for the name of the match.
  await act(page, 'button', 'Table')
  await finished(page)
  await expect(cell(page, 'Raka', 2)).toHaveJSProperty('readOnly', true)
  await act(page, 'textbox', 'Raka, round 2')
  if (isTouch()) await expect(page.getByRole('group', { name: 'Score pad' })).toBeHidden()
  else await page.keyboard.type('9')
  await expect(cell(page, 'Raka', 2)).toHaveValue('20')
  await expect(button(page, 'Add player')).toHaveCount(0)
  await expect(page.getByText('The match has ended. Scores are locked.')).toBeVisible()
  await expect(button(page, 'New match')).toBeVisible()
  await page.getByRole('textbox', { name: 'Match name' }).fill('Saturday final')

  // A reload gets the last picture at once.
  await act(page, 'button', 'Scoreboard')
  await finished(page)
  await page.reload()
  await ready(page)
  await expect(heading(page, 'Saturday final')).toBeAttached()
  expect(await champions(page)).toEqual(['Raka 150'])
  await finished(page, 1000)
  expect(await played(page)).toEqual([])

  // Reopened: the lanes again, and no finale in reverse.
  await act(page, 'button', 'Reopen')
  await finished(page)
  await expect.poll(() => lanes(page)).toEqual(['1 Raka 150', '2 Dina 145', '3 Bimo 98'])
  await expect(page.locator('[data-final]')).toHaveCount(0)
  await expect(button(page, 'End match')).toBeVisible()
  expect(await played(page)).toEqual([])

  await act(page, 'button', 'Table')
  await finished(page)
  await enter(page, 'Raka', 2, 5)
  await end(page)

  await expect.poll(() => played(page)).toContain('finale')
  await finished(page)
  expect(await champions(page)).toEqual(['Dina 145'])
  expect(await standings(page)).toEqual(['1 Dina 145', '2 Raka 135', '3 Bimo 98'])

  // The next match, with the same players in the order in which they stand.
  await act(page, 'button', 'New match')
  await expect(dialog(page)).toContainText('Start a new match? The scores of this one are lost.')
  await expect(button(page, 'Keep')).toBeFocused()
  await act(page, 'button', 'Same players')

  await expect.poll(() => lanes(page)).toEqual(['- Dina 0', '- Raka 0', '- Bimo 0'])
  await expect.poll(() => played(page)).toContain('enter')
  await finished(page)
  await expect(heading(page, 'Untitled match')).toBeVisible()
  await expect(page.getByText('Round 00/20')).toBeVisible()
  await expect(button(page, 'End match')).toBeDisabled()

  // And an empty one, from the menu.
  await act(page, 'button', 'Menu')
  await act(page, 'button', 'New match')
  await act(page, 'button', 'Empty match')

  await expect.poll(() => lanes(page)).toEqual(['- Player 1 0', '- Player 2 0'])
  expect(errors).toEqual([])
})

test('is skipped to the last picture by a tap, and by a key that does nothing else', async ({
  page,
}) => {
  const errors = errorsOf(page)
  await seed(page, SIX)
  await visit(page, '/#scoreboard')
  await still(page)

  await end(page)
  await playing(page)
  const middle = page.viewportSize()!
  if (isTouch()) await page.touchscreen.tap(middle.width / 2, middle.height / 2)
  else await page.mouse.click(middle.width / 2, middle.height / 2)

  // Six players take four seconds, so this is the skip.
  await finished(page, 1000)
  expect(await champions(page)).toEqual(['Dina 145'])
  await expect(page.getByTestId('board-announcement')).toContainText('Final. Dina wins with 145.')
  expect(await leftovers(page)).toEqual([])
  await expect(dialog(page)).toHaveCount(0)

  await act(page, 'button', 'Reopen')
  await finished(page)
  await end(page)
  await playing(page)
  await page.keyboard.press('Space')

  await finished(page, 1000)
  // The key pressed nothing: the match is still ended.
  await expect(button(page, 'Reopen')).toBeVisible()
  expect(await champions(page)).toEqual(['Dina 145'])
  expect(errors).toEqual([])
})

/** Notes every frame of a finale in which the champion's name is outside the board. */
const watchName = (page: Page) =>
  page.evaluate(() => {
    const strays: string[] = []
    Object.assign(window, { strays })
    const look = () => {
      const board = document.querySelector('.board[data-motion="finale"]')
      const name = board?.querySelector('[data-champion-name] > span')
      if (board && name) {
        const [frame, box] = [board, name].map((element) => element.getBoundingClientRect())
        if (box.top < frame.top - 1 || box.right > frame.right + 1) {
          strays.push(`${Math.round(box.left)},${Math.round(box.top)}`)
        }
      }
      requestAnimationFrame(look)
    }
    look()
  })

test("takes the champion's name from its lane to its place, never off the board", async ({
  page,
}) => {
  await seed(page, SIX)
  await visit(page, '/#scoreboard')
  await still(page)
  await watchName(page)

  await end(page)
  await playing(page)
  await finished(page)

  expect(await page.evaluate(() => (window as unknown as { strays: string[] }).strays)).toEqual([])
})

test("leaves joint champions' names and totals clear of one another", async ({ page }) => {
  await seed(page, { Raka: 145, Dina: 145, Bimo: 98 })
  await visit(page, '/#scoreboard')
  await still(page)

  await end(page)
  await finished(page)

  // Fitted while the totals were still running up, a name would reach into the finished total.
  const overlaps = await page.locator('[data-champion]').evaluateAll((bands) =>
    bands.filter((band) => {
      const [name, total] = ['[data-champion-name] > span', '[data-champion-total]'].map((part) =>
        band.querySelector(part)!.getBoundingClientRect(),
      )
      return (
        name.right > total.left + 1 &&
        total.right > name.left + 1 &&
        name.bottom > total.top + 1 &&
        total.bottom > name.top + 1
      )
    }),
  )
  expect(overlaps).toHaveLength(0)
})

test('ends at once when the match is reopened under it', async ({ page }) => {
  const errors = errorsOf(page)
  await seed(page, SIX)
  await visit(page, '/#scoreboard')
  await still(page)
  await end(page)
  await playing(page)

  // A press on the button itself: the tap that skips and the click are one.
  await act(page, 'button', 'Reopen')

  await finished(page)
  await expect.poll(() => lanes(page)).toHaveLength(6)
  await expect(page.locator('[data-final]')).toHaveCount(0)
  await expect(page.locator('.lane[data-struck]')).toHaveCount(0)
  for (const lane of await laneList(page).all()) await expect(lane).toBeInViewport({ ratio: 0.9 })
  expect(errors).toEqual([])
})

test('shows all 16 players and their ranks on the last picture without scrolling', async ({
  page,
}) => {
  await seed(page, SIXTEEN)
  await visit(page, '/#scoreboard')
  await still(page)

  await end(page)
  await finished(page)

  expect(await standings(page)).toHaveLength(16)
  for (const row of await page.locator('[data-final-row]').all()) {
    await expect(row).toBeInViewport({ ratio: 1 })
  }
  await expect(button(page, 'New match')).toBeInViewport({ ratio: 1 })
  const scrolls = await page
    .locator('.final')
    .evaluate((final) => final.scrollHeight - final.clientHeight)
  expect(scrolls).toBeLessThanOrEqual(0)
})

test('goes straight to the last picture under the reduced-motion preference', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await record(page)
  await seed(page, SIX)
  await visit(page, '/#scoreboard')
  await still(page)

  await end(page)

  await finished(page, 1000)
  expect(await champions(page)).toEqual(['Dina 145'])
  await expect(laneList(page)).toHaveCount(0)
  expect(await moved(page)).toBe(0)
  await expect(page.getByTestId('board-announcement')).toContainText('Final. Dina wins with 145.')
})

/** The limits count by address, and every test of every size runs against the one server. */
const address = () => ({
  'CF-Connecting-IP': `10.${crypto.getRandomValues(new Uint8Array(3)).join('.')}`,
})

async function viewer(browser: Browser) {
  const context = await browser.newContext({ extraHTTPHeaders: address() })
  const page = await context.newPage()
  const errors = errorsOf(page)
  await record(page)
  return { context, page, errors }
}

test('is followed on a shared Scoreboard: the end, the reopening, and the next match', async ({
  page,
  browser,
}) => {
  const errors = errorsOf(page)
  await page.setExtraHTTPHeaders(address())
  await seed(page, THREE)
  await visit(page)
  await act(page, 'button', 'Share')
  await act(page, 'button', 'Start sharing')
  await expect(button(page, 'Share: live')).toBeVisible()
  const link = `http://${await page.getByTestId('share-link').textContent()}`
  await act(page, 'button', 'Close')
  const watching = await viewer(browser)
  await watching.page.goto(link)
  await expect.poll(() => lanes(watching.page)).toHaveLength(3)
  await finished(watching.page)

  await end(page)

  await expect.poll(() => played(watching.page)).toContain('finale')
  await finished(watching.page)
  expect(await champions(watching.page)).toEqual(['Dina 145'])
  await expect(watching.page.getByTestId('board-announcement')).toHaveText(
    'Final. Dina wins with 145. Raka 130. Bimo 98.',
  )
  // Nothing on it changes anything.
  await expect(watching.page.getByRole('button')).toHaveCount(2)

  // Whoever opens the link after the end gets the last picture at once.
  const late = await viewer(browser)
  await late.page.goto(link)
  await expect.poll(() => champions(late.page)).toEqual(['Dina 145'])
  await finished(late.page, 1000)
  expect(await played(late.page)).toEqual([])
  await expect(late.page.getByTestId('board-announcement')).toHaveText('')

  await act(page, 'button', 'Reopen')
  await expect.poll(() => lanes(watching.page)).toEqual(['1 Dina 145', '2 Raka 130', '3 Bimo 98'])
  await finished(watching.page)
  await expect(watching.page.locator('[data-final]')).toHaveCount(0)

  await act(page, 'button', 'Table')
  await finished(page)
  await enter(page, 'Raka', 2, 40)
  await leaveScores(page)
  await expect.poll(() => lanes(watching.page)).toEqual(['1 Raka 170', '2 Dina 145', '3 Bimo 98'])
  await end(page)
  await expect.poll(() => champions(watching.page)).toEqual(['Raka 170'])
  await finished(watching.page)

  // The share goes on into the next match, under the same link.
  await finished(page)
  await act(page, 'button', 'New match')
  await act(page, 'button', 'Same players')
  await expect.poll(() => lanes(watching.page)).toEqual(['- Raka 0', '- Dina 0', '- Bimo 0'])
  await expect(watching.page.locator('[data-final]')).toHaveCount(0)
  await finished(watching.page)
  await expect(button(page, 'Share: live')).toBeVisible()

  expect(errors).toEqual([])
  expect(watching.errors).toEqual([])
  expect(late.errors).toEqual([])
  await watching.context.close()
  await late.context.close()
})
