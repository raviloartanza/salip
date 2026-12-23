import { expect, type Page, test } from '@playwright/test'
import {
  act,
  button,
  columns,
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

/** What each column shows of its name and of its total, and the size of each. */
const texts = (page: Page) =>
  columns(page).evaluateAll((all) =>
    all.map((column) => {
      const part = (of: string) => column.querySelector<HTMLElement>(`[data-${of}]`)!
      const [name, total] = [part('name'), part('total')]
      return {
        name: name.textContent!,
        // A name runs up its column, a total across it.
        wholeName: name.scrollHeight <= name.clientHeight + 1,
        wholeTotal: total.scrollWidth <= total.clientWidth + 1,
        size: parseFloat(getComputedStyle(name).fontSize),
        width: parseFloat(getComputedStyle(name).fontStretch),
        lead: column.hasAttribute('data-lead'),
      }
    }),
  )

// One player far ahead, and totals of three figures and a minus sign behind.
for (const count of [2, 3, 5, 8]) {
  test(`shows names of 8 letters and their totals whole, with ${count} players`, async ({
    page,
  }) => {
    await seed(page, [
      ['Al', 999],
      ...Array.from({ length: count - 1 }, (_, i): [string, number] => [EIGHT[i], -101 - i]),
    ])
    await visit(page)

    const shown = await texts(page)

    expect(shown.filter((column) => !column.wholeName).map((column) => column.name)).toEqual([])
    expect(shown.filter((column) => !column.wholeTotal).map((column) => column.name)).toEqual([])
    // The columns of one width share one size of name.
    expect(new Set(shown.filter((column) => !column.lead).map((column) => column.size)).size).toBe(1)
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

  const of = (name: string) => shown.find((column) => column.name === name)!
  // A name that is cut is at the narrowest width first. A size is a whole number of pixels, which may
  // leave room for the whole name a step above it.
  expect(of(long).width).toBeLessThanOrEqual(64)
  if (!of(long).wholeName) expect(of(long).width).toBe(62)
  // Elsewhere the names can still shrink far enough to hold it.
  if (test.info().project.name === 'laptop') expect(of(long).wholeName).toBe(false)
  expect(of('B').wholeName).toBe(true)
  expect(shown.filter((column) => !column.wholeTotal).map((column) => column.name)).toEqual([])
  await expect(columns(page).last()).toContainText('−9999900')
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
