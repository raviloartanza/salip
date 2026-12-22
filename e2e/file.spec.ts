import { readFile } from 'node:fs/promises'
import { expect, type Page, test } from '@playwright/test'
import {
  act,
  enter,
  errorsOf,
  leaveScores,
  played,
  record,
  rows,
  still,
  visit,
} from './support'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const dialog = (page: Page) => page.getByRole('dialog').filter({ hasText: '?' })
const matchName = (page: Page) => page.getByRole('textbox', { name: 'Match name' })

async function fromMenu(page: Page, name: string) {
  await act(page, 'button', 'Menu')
  await act(page, 'button', name)
}

/** Press Export CSV and give back what was saved. */
async function exported(page: Page, press: () => Promise<void>) {
  const download = page.waitForEvent('download')
  await press()
  const file = await download
  return { name: file.suggestedFilename(), text: await readFile(await file.path(), 'utf8') }
}

async function choose(page: Page, text: string) {
  const chooser = page.waitForEvent('filechooser')
  await fromMenu(page, 'Import CSV')
  await (await chooser).setFiles({
    name: 'match.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(text),
  })
}

test('exports a match, starts a new one, imports the file, and finds the same match', async ({
  page,
}) => {
  const errors = errorsOf(page)
  await visit(page)
  await matchName(page).fill('Friday final')
  await page.getByRole('textbox', { name: 'Name of player 1' }).fill('=Raka, the "fast"')
  await page.getByRole('textbox', { name: 'Name of player 2' }).fill('Дина 日本')
  await enter(page, '=Raka, the "fast"', 1, -20)
  await enter(page, 'Дина 日本', 1, 35)
  await leaveScores(page)
  const before = await rows(page)
  expect(before).toEqual(['1 Дина 日本 35', '2 =Raka, the "fast" −20'])

  const file = await exported(page, () => fromMenu(page, 'Export CSV'))
  expect(file.name).toMatch(/^Friday final \d{4}-\d{2}-\d{2}\.csv$/)
  expect(file.text).toBe(
    '\uFEFFSalip match,1\r\nMatch name,Friday final\r\nWin rule,Highest wins\r\nStatus,Live\r\n\r\n' +
      `Rank,Player,${Array.from({ length: 20 }, (_, i) => `Round ${i + 1}`)},Total\r\n` +
      `1,Дина 日本,35${','.repeat(19)},35\r\n` +
      `2,"'=Raka, the ""fast""",-20${','.repeat(19)},-20\r\n`,
  )

  await fromMenu(page, 'New match')
  // The new match offers the export too, and waits.
  await exported(page, () => dialog(page).getByRole('button', { name: 'Export first' }).click())
  await dialog(page).getByRole('button', { name: 'Empty match' }).click()
  await expect.poll(() => rows(page)).toEqual(['- Player 1 0', '- Player 2 0'])

  await choose(page, file.text)
  await expect(dialog(page)).toContainText(
    'Replace this match with "Friday final"? The name and players of this one are lost.',
  )
  await expect(button(page, 'Keep')).toBeFocused()
  await dialog(page).getByRole('button', { name: 'Replace match' }).click()

  await expect(matchName(page)).toHaveValue('Friday final')
  await expect.poll(() => rows(page)).toEqual(before)
  await page.reload()
  await expect.poll(() => rows(page)).toEqual(before)
  expect(errors).toEqual([])
})

test('changes nothing for a file with an error, and names it with its row', async ({ page }) => {
  const errors = errorsOf(page)
  await visit(page)
  await enter(page, 'Player 1', 1, 4)
  await leaveScores(page)

  await choose(
    page,
    'Salip match;1\nMatch name;x\nWin rule;Highest wins\nStatus;Live\n;\nRank;Player;Round 1;Total\n1;Sari;abc;0\n2;Tono;1;x\n3;Bimo;z;0',
  )

  const message = page.locator('.message')
  await expect(message).toContainText('Row 7: "abc" is not a score. 1 more error. Nothing was changed.')
  await expect(dialog(page)).toHaveCount(0)
  expect(await rows(page)).toEqual(['1 Player 1 4', '2 Player 2 0'])
  // It stays until it is dismissed.
  await page.waitForTimeout(5500)
  await expect(message).toBeVisible()
  await act(page, 'button', 'Dismiss')
  await expect(message).toHaveCount(0)
  expect(errors).toEqual([])
})

test('brings an ended match back ended, with its last picture and no finale', async ({ page }) => {
  const errors = errorsOf(page)
  await record(page)
  await visit(page, '/#scoreboard')
  await still(page)

  await choose(
    page,
    'Salip match,1\nMatch name,Final\nWin rule,Lowest wins\nStatus,Ended\n\nRank,Player,Round 1,Total\n1,Sari,3,3\n2,Tono,9,9',
  )
  await dialog(page).getByRole('button', { name: 'Replace match' }).click()

  await expect(page.locator('[data-champion]')).toContainText('Sari')
  await still(page)
  expect(await played(page)).not.toContain('finale')
  await expect(page.getByTestId('board-announcement')).toHaveText('')
  await expect(button(page, 'Reopen')).toBeVisible()
  expect(errors).toEqual([])
})

test.describe('where decimals are written with a comma', () => {
  test.use({ locale: 'id-ID' })

  test('separates the fields with a semicolon', async ({ page }) => {
    await visit(page)

    const file = await exported(page, () => fromMenu(page, 'Export CSV'))

    expect(file.text).toContain('Salip match;1\r\n')
  })
})

test('says beside the export, in Safari alone, that Safari may delete the match', async ({
  page,
}) => {
  const note = page.getByText('Safari may delete the match after 7 days of use without a visit.')
  await visit(page)
  await act(page, 'button', 'Menu')
  await expect(button(page, 'Export CSV')).toBeVisible()
  await expect(note).toHaveCount(0)

  await page.addInitScript(() =>
    Object.defineProperty(Navigator.prototype, 'vendor', { get: () => 'Apple Computer, Inc.' }),
  )
  await page.reload()
  await act(page, 'button', 'Menu')

  await expect(note).toBeVisible()
})
