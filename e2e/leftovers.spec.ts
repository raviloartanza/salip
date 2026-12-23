import { expect, type Page, test } from '@playwright/test'
import {
  act,
  button,
  blocks,
  enter,
  errorsOf,
  leaveScores,
  openTable,
  panel,
  played,
  seed,
  toTable,
  visit,
} from './support'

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
const SIX = ['Rahmat', 'Sutomo', 'Kurnia', 'Melati']

/** What each block shows of its name and of its total, and the size of each. */
const texts = (page: Page) =>
  blocks(page).evaluateAll((all) =>
    all.map((block) => {
      const part = (of: string) => block.querySelector<HTMLElement>(`[data-${of}]`)!
      const [name, total] = [part('name'), part('total')]
      // The line is turned, so a name that is too long overflows along its own width.
      const inside = (of: Element) => {
        const [a, b] = [of.getBoundingClientRect(), block.getBoundingClientRect()]
        return a.top >= b.top - 1 && a.left >= b.left - 1 && a.right <= b.right + 1
      }
      return {
        name: name.textContent!,
        wholeName: name.scrollWidth <= name.clientWidth + 1,
        wholeTotal: inside(total),
        size: parseFloat(getComputedStyle(name).fontSize),
        width: parseFloat(getComputedStyle(name).fontStretch),
      }
    }),
  )

// One player far ahead, and totals of three figures and a minus sign behind.
// With few players the names are large, down to a sixth of the height and no further (DESIGN.md,
// Typography, Sizing the line on a block): there a line holds six letters beside such a total.
for (const [count, names] of [
  [2, SIX],
  [3, SIX],
  [5, SIX],
  [8, EIGHT],
] as const) {
  test(`shows names of ${names[0].length} letters and their totals whole, with ${count} players`, async ({
    page,
  }) => {
    await seed(page, [
      ['Al', 999],
      ...Array.from({ length: count - 1 }, (_, i): [string, number] => [names[i], -101 - i]),
    ])
    await visit(page)

    const shown = await texts(page)

    expect(shown.filter((block) => !block.wholeName).map((block) => block.name)).toEqual([])
    expect(shown.filter((block) => !block.wholeTotal).map((block) => block.name)).toEqual([])
    // Everybody's name has one size, the leader's too.
    expect(new Set(shown.map((block) => block.size)).size).toBe(1)
  })
}

test('narrows the longest name and only then cuts it, and shows the largest totals whole', async ({
  page,
}) => {
  const long = 'W'.repeat(24)
  const rounds = Array(100).fill(-99999)
  await seed(
    page,
    [
      ['a', 0],
      [long, -1],
      ['B', -5],
      ['Christopher Alexander', ...rounds],
      ['Maya', -10],
      ['Agus', -11],
      ['Tono', -12],
      ['Sari', -13],
    ],
    { roundCount: 100 },
  )
  await visit(page)

  const shown = await texts(page)

  const of = (name: string) => shown.find((block) => block.name === name)!
  // A name that is cut is at the narrowest width first. A size is a whole number of pixels, which may
  // leave room for the whole name a step above it.
  expect(of(long).width).toBeLessThanOrEqual(64)
  if (!of(long).wholeName) expect(of(long).width).toBe(62)
  // Elsewhere the names can still shrink far enough to hold it.
  if (test.info().project.name === 'laptop') expect(of(long).wholeName).toBe(false)
  expect(of('B').wholeName).toBe(true)
  expect(shown.filter((block) => !block.wholeTotal).map((block) => block.name)).toEqual([])
  await expect(blocks(page).last()).toContainText('−9999900')
})

test('leaves the focus on the first name after a new match by keyboard', async ({ page }) => {
  const errors = errorsOf(page)
  await openTable(page)
  await enter(page, 'Player 1', 1, 4)
  await leaveScores(page)
  const press = async (name: string) => {
    await panel(page, 'Match')
    await button(page, name).focus()
    await page.keyboard.press('Enter')
  }
  await press('End match')
  await page.getByRole('dialog').getByRole('button', { name: 'End match' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('list', { name: 'Champion' })).toBeVisible()
  await played(page)

  await toTable(page)
  await press('New match')
  await page.getByRole('dialog').getByRole('button', { name: 'Same players' }).focus()
  await page.keyboard.press('Enter')

  await expect(page.locator('tbody [data-name]').first()).toBeFocused()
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
