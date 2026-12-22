import { expect, type Page, test } from '@playwright/test'
import { act, cell, enter, errorsOf, leaveScores, visit } from './support'

/** Where the target brackets and the active cell are, each as left, top, width, height. */
const places = (page: Page) =>
  page.evaluate(() =>
    ['[data-brackets]:not([hidden])', 'td[data-active]'].map((selector) => {
      const box = document.querySelector(selector)?.getBoundingClientRect()
      return box ? [box.left, box.top, box.width, box.height].map(Math.round) : null
    }),
  )

const onTheActiveCell = async (page: Page) => {
  const [brackets, active] = await places(page)
  return active !== null && JSON.stringify(brackets) === JSON.stringify(active)
}

test('the brackets snap on to the active score and travel with it', async ({ page }) => {
  await visit(page)
  await expect(page.locator('[data-brackets]')).toBeHidden()

  await act(page, 'textbox', 'Player 1, round 1')
  await expect.poll(() => onTheActiveCell(page)).toBe(true)
  await act(page, 'textbox', 'Player 2, round 2')
  await expect.poll(() => onTheActiveCell(page)).toBe(true)

  await leaveScores(page)
  await expect(page.locator('[data-brackets]')).toBeHidden()
})

test('rows slide to their new order and leave nothing behind', async ({ page }) => {
  const errors = errorsOf(page)
  await page.addInitScript(() => {
    const seen = { slid: false }
    Object.assign(window, { seen })
    new MutationObserver(() => {
      seen.slid ||= document.querySelector('.table-scroll[data-motion]') !== null
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-motion'] })
  })
  await visit(page)
  // The motion arrives when the browser is idle.
  await page.waitForLoadState('networkidle')

  await enter(page, 'Player 2', 1, 8)
  await leaveScores(page)

  await expect
    .poll(() => page.evaluate(() => (window as unknown as { seen: { slid: boolean } }).seen.slid))
    .toBe(true)
  await expect(page.locator('[data-motion], .row-ghost')).toHaveCount(0)
  await expect(page.locator('tbody tr[data-player]').first().locator('[data-name]')).toHaveAttribute(
    'placeholder',
    'Player 2',
  )
  const styled = await page
    .locator('tbody tr[data-player]')
    .evaluateAll((rows) =>
      rows.map((row) => row.getAttribute('style') ?? '').filter((style) => style !== ''),
    )
  expect(styled).toEqual([])
  await expect(cell(page, 'Player 2', 1)).toHaveValue('8')
  expect(errors).toEqual([])
})
