import { expect, test } from '@playwright/test'
import { cell, enter, errorsOf, leaveScores, openTable } from './support'

test('rows slide to their new order and leave nothing behind', async ({ page }) => {
  const errors = errorsOf(page)
  await page.addInitScript(() => {
    const seen = { slid: false }
    Object.assign(window, { seen })
    new MutationObserver(() => {
      seen.slid ||= document.querySelector('.table-scroll[data-motion]') !== null
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-motion'] })
  })
  await openTable(page)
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
