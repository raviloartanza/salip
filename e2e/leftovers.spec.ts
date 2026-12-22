import { expect, type Page, test } from '@playwright/test'
import { act, enter, errorsOf, laneList, leaveScores, still, visit } from './support'

/** A stored match of these players and totals, won in round 1. */
const stored = (players: [name: string, total: number][]) =>
  JSON.stringify({
    version: 1,
    name: 'Friday final',
    winRule: 'highest',
    status: 'live',
    roundCount: 20,
    players: players.map(([name, total], id) => ({
      id: `p${id}`,
      name,
      scores: Array.from({ length: 20 }, (_, round) => (round === 0 ? total : null)),
    })),
  })

const EIGHT = [
  'Muhammad',
  'Wulandar',
  'Bambangg',
  'Kurniawa',
  'Ramadhan',
  'Mamoudou',
  'Setiawan',
  'Christof',
]

/** The names that do not show whole, and the size of the letters of each against its lane's. */
const names = (page: Page) =>
  laneList(page).evaluateAll((lanes) =>
    lanes.map((lane) => {
      const name = lane.querySelector<HTMLElement>('[data-name]')!
      const range = document.createRange()
      range.selectNodeContents(name)
      const size = parseFloat(getComputedStyle(name).fontSize)
      name.style.fontSize = ''
      const full = parseFloat(getComputedStyle(name).fontSize)
      name.style.fontSize = `${size}px`
      return {
        name: name.textContent!,
        whole: range.getBoundingClientRect().width <= name.getBoundingClientRect().width + 0.01,
        share: size / full,
        width: parseFloat(getComputedStyle(name).fontStretch),
        total: parseFloat(getComputedStyle(lane.querySelector('[data-total]')!).fontSize),
      }
    }),
  )

// One player far ahead, so that every other lane is as short as a lane gets.
for (const count of [2, 3, 4, 6, 8, 12, 16]) {
  test(`fits names of 8 letters beside −100 and less, with ${count} players`, async ({ page }) => {
    const players: [string, number][] = [
      ['Al', 999],
      ...Array.from({ length: count - 1 }, (_, i): [string, number] => [
        EIGHT[i % EIGHT.length],
        -101 - i,
      ]),
    ]
    await page.addInitScript((match) => localStorage.setItem('salip.match', match), stored(players))
    await visit(page, '/#scoreboard')
    await still(page)

    const shown = await names(page)

    // DESIGN.md promises them whole on a phone; a laptop has room to spare. A tablet in portrait
    // gives its totals more of the lane, and its widest names end in an ellipsis.
    if (test.info().project.name !== 'tablet') {
      expect(shown.filter((lane) => !lane.whole).map((lane) => lane.name)).toEqual([])
    }
    for (const lane of shown) expect(lane.share).toBeGreaterThanOrEqual(0.59)
  })
}

test('narrows a long name, then makes it smaller, and only then cuts it, never its total', async ({
  page,
}) => {
  const long = 'W'.repeat(24)
  await page.addInitScript(
    (match) => localStorage.setItem('salip.match', match),
    stored([
      ['Al', 999],
      [long, -100],
      ['Bo', -101],
    ]),
  )
  await visit(page, '/#scoreboard')
  await still(page)

  const [, longest, short] = await names(page)

  expect(longest.width).toBe(50)
  expect(longest.total).toBe(short.total)
  if (test.info().project.name === 'phone') {
    expect(longest.whole).toBe(false)
    expect(longest.share).toBeCloseTo(0.6, 1)
  }
  expect(short.share).toBe(1)
})

test('leaves the focus on the match name after a new match by keyboard', async ({ page }) => {
  const errors = errorsOf(page)
  await visit(page)
  await enter(page, 'Player 1', 1, 4)
  await leaveScores(page)
  const press = async (name: string) => {
    const target = page.getByRole('button', { name, exact: true })
    await target.focus()
    await page.keyboard.press('Enter')
  }
  await press('End match')
  await page.getByRole('dialog').getByRole('button', { name: 'End match' }).focus()
  await page.keyboard.press('Enter')
  await still(page)

  // From the last picture, whose button goes with the match.
  await page.locator('.final-offer button').focus()
  await page.keyboard.press('Enter')
  await page.getByRole('dialog').getByRole('button', { name: 'Same players' }).focus()
  await page.keyboard.press('Enter')

  await expect(page.getByRole('textbox', { name: 'Match name' })).toBeFocused()
  expect(errors).toEqual([])
})

test('says that a stored match could not be read, until it is dismissed', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', 'yes')
    localStorage.setItem('salip.match', '{"version":2}')
  })
  await visit(page)
  const message = page.locator('.message')

  await expect(message).toContainText('Your last match could not be read, so a new one was started.')
  await page.waitForTimeout(5500)
  await expect(message).toBeVisible()
  await act(page, 'button', 'Dismiss')
  await expect(message).toHaveCount(0)
})
