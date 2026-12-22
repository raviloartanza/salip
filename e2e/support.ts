import { expect, type Page, test } from '@playwright/test'

/** On the touch sizes scores are entered with the score pad, on the laptop with the keyboard. */
export const isTouch = () => test.info().project.name !== 'laptop'

export const act = async (page: Page, role: 'button' | 'textbox' | 'radio', name: string) => {
  const target = page.getByRole(role, { name, exact: true })
  await (isTouch() ? target.tap() : target.click())
}

export const pad = (page: Page) => page.getByRole('group', { name: 'Score pad' })

export const cell = (page: Page, player: string, round: number) =>
  page.getByRole('textbox', { name: `${player}, round ${round}`, exact: true })

/** Write a score into the score that is active. */
export async function write(page: Page, score: number) {
  if (!isTouch()) return page.keyboard.type(String(score))
  if (score < 0) await pad(page).getByRole('button', { name: 'Change sign' }).tap()
  for (const digit of String(Math.abs(score))) {
    await pad(page).getByRole('button', { name: digit, exact: true }).tap()
  }
}

export async function enter(page: Page, player: string, round: number, score: number) {
  await act(page, 'textbox', `${player}, round ${round}`)
  await write(page, score)
  await expect(cell(page, player, round)).toHaveValue(String(score))
  // The pad never takes the cursor out of the score.
  await expect(cell(page, player, round)).toBeFocused()
}

export async function leaveScores(page: Page) {
  if (isTouch()) await pad(page).getByRole('button', { name: 'Done' }).tap()
  else await page.getByRole('caption').evaluate(() => (document.activeElement as HTMLElement).blur())
}

/** The prerendered first visit takes no input until the application has taken its place. */
export const ready = (page: Page) => expect(page.locator('[data-preview]')).toHaveCount(0)

export async function visit(page: Page, address = '/') {
  await page.goto(address)
  await ready(page)
}

export function errorsOf(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type())) errors.push(message.text())
  })
  return errors
}
