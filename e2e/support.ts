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

/** The Table's rows as they stand: rank, name, total. */
export const rows = (page: Page) =>
  page.locator('tbody tr[data-player]').evaluateAll((all) =>
    all.map((row) => {
      const name = row.querySelector<HTMLInputElement>('[data-name]')!
      const rank = row.querySelector('[data-rank]')!.textContent!.match(/\d+/)?.[0] ?? '-'
      return `${rank} ${name.value || name.placeholder} ${row.querySelector('[data-total]')!.textContent}`
    }),
  )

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

export const laneList = (page: Page) => page.locator('.lanes-list > [data-lane]')

/** The lanes as they stand: rank, name, total. */
export const lanes = (page: Page) =>
  laneList(page).evaluateAll((all) =>
    all.map((lane) => {
      const text = (part: string) => lane.querySelector(`[data-${part}]`)!.textContent!
      return `${text('rank').match(/\d+/)?.[0] ?? '-'} ${text('name')} ${text('total')}`
    }),
  )

/** No motion is running: none of a settle or of Grid start, and no slab of the Shutter. */
export const still = (page: Page) => expect(page.locator('[data-motion], [data-slab]')).toHaveCount(0)

/** Keep what kinds of motion the page has played, and every lane that was moved. */
export const record = (page: Page) =>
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

export const played = (page: Page) =>
  page.evaluate(() => [...(window as unknown as { seen: { played: Set<string> } }).seen.played])

export const moved = (page: Page) =>
  page.evaluate(() => (window as unknown as { seen: { moved: number } }).seen.moved)
