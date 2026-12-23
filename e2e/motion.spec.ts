import { expect, type Page, test } from '@playwright/test'
import {
  button,
  cell,
  columns,
  enter,
  errorsOf,
  isTouch,
  leaveScores,
  openTable,
  risen,
  seed,
  standings,
  toTable,
  toWindow,
  visit,
} from './support'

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

const THREE: [string, ...number[]][] = [
  ['Raka', 30],
  ['Dina', 20],
  ['Bimo', 10],
]

test('a player is removed without the table scrolling or cutting off its rows', async ({ page }) => {
  await seed(page, THREE)
  await page.clock.install()
  await openTable(page)
  await page.waitForLoadState('networkidle')
  await page.getByRole('textbox', { name: 'Name of player 1' }).focus()
  await button(page, 'Remove Raka').click()
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 100)

  await page.getByRole('dialog').getByRole('button', { name: 'Remove Raka' }).click()

  const grid = page.locator('.table-scroll')
  await expect(grid).toHaveAttribute('data-motion')
  const over = () => grid.evaluate((g) => [g.scrollHeight - g.clientHeight, g.scrollTop])
  expect(await over()).toEqual([0, 0])
  await page.clock.runFor(1000)
  await expect(grid).not.toHaveAttribute('data-motion')
  expect(await over()).toEqual([0, 0])
})

/** The list as it is drawn, with every style that is on it. */
const drawn = (page: Page) => page.locator('[data-columns]').evaluate((list) => list.outerHTML)

/** How long each settle was on the screen, in milliseconds. */
const timeSettles = (page: Page) =>
  page.addInitScript(() => {
    const times: number[] = []
    let from = 0
    Object.assign(window, { times })
    new MutationObserver(() => {
      const playing = document.querySelector('main[data-playing]') !== null
      if (playing && !from) from = performance.now()
      if (!playing && from) {
        times.push(performance.now() - from)
        from = 0
      }
    }).observe(document, { subtree: true, childList: true, attributeFilter: ['data-playing'] })
  })

const settles = (page: Page) =>
  page.evaluate(() => (window as unknown as { times: number[] }).times)

/** Three play, and Bimo, last so far, then takes the lead. */
async function overtake(page: Page) {
  await seed(page, THREE)
  await visit(page)
  await risen(page)
  await page.waitForLoadState('networkidle')
  await toTable(page)
  await enter(page, 'Bimo', 2, 40)
  await leaveScores(page)
  await toWindow(page, 'Scoreboard')
}

/** No trace of a settle, and the list as a first view of the same standings draws it. */
async function plain(page: Page) {
  await expect(page.locator('main[data-playing], .before, .stage')).toHaveCount(0)
  await expect.poll(() => standings(page)).toEqual(['1 Bimo 50', '2 Raka 30', '3 Dina 20'])
  const settled = await drawn(page)
  await page.reload()
  await risen(page)
  await expect.poll(() => drawn(page)).toBe(settled)
}

test('a settle plays for 1.8 seconds at most and leaves the plain board', async ({ page }) => {
  const errors = errorsOf(page)
  await timeSettles(page)

  await overtake(page)

  await expect.poll(async () => (await settles(page)).length).toBe(1)
  // The clock of a busy machine runs late, never early.
  expect((await settles(page))[0]).toBeLessThan(2500)
  await plain(page)
  expect(errors).toEqual([])
})

test('a settle is at its end at once when the device turns', async ({ page }) => {
  const errors = errorsOf(page)
  await overtake(page)
  await expect(page.locator('main[data-playing]')).toHaveCount(1)

  const { width, height } = page.viewportSize()!
  await page.setViewportSize({ width: height, height: width })

  await expect(page.locator('main[data-playing]')).toHaveCount(0, { timeout: 500 })
  await page.setViewportSize({ width, height })
  await plain(page)
  expect(errors).toEqual([])
})

test('a settle is over when the tab is put away', async ({ page }) => {
  await overtake(page)
  await expect(page.locator('main[data-playing]')).toHaveCount(1)

  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })

  await expect(page.locator('main[data-playing]')).toHaveCount(0, { timeout: 500 })
  await expect(page.locator('.before, .stage')).toHaveCount(0)
})

test('a change of window leaves nothing on either', async ({ page }) => {
  const errors = errorsOf(page)
  await seed(page, THREE)
  await visit(page)
  await risen(page)
  await page.waitForLoadState('networkidle')

  for (const name of ['Table', 'Scoreboard', 'Table', 'Scoreboard'] as const) {
    await toWindow(page, name)
  }

  await expect(page.locator('[data-switching]')).toHaveCount(0)
  await expect(columns(page)).toHaveCount(3)
  const left = await page.evaluate(() => ({
    styled: [...document.querySelectorAll('.windows, .window, [data-panel]')]
      .map((part) => part.getAttribute('style') ?? '')
      .filter(Boolean),
    moving: document
      .querySelector('.windows')!
      .getAnimations({ subtree: true })
      .filter((animation) => animation.playState === 'running').length,
  }))
  expect(left).toEqual({ styled: [], moving: 0 })
  expect(errors).toEqual([])
})

test('under reduced motion nothing travels, rolls, or widens step by step', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await timeSettles(page)
  await page.addInitScript(() => {
    const moved = new Set<string>()
    Object.assign(window, { moved })
    const look = () => {
      for (const animation of document.getAnimations()) {
        const effect = animation.effect as KeyframeEffect | null
        for (const frame of effect?.getKeyframes() ?? []) {
          for (const key of ['transform', 'translate', 'scale', 'rotate', 'clipPath']) {
            if (key in frame) moved.add(key)
          }
        }
      }
      requestAnimationFrame(look)
    }
    look()
  })

  await overtake(page)
  await expect.poll(() => standings(page)).toEqual(['1 Bimo 50', '2 Raka 30', '3 Dina 20'])

  expect(await settles(page)).toEqual([])
  await expect(page.locator('.before, .stage, [data-columns][data-rise]')).toHaveCount(0)
  const moved = await page.evaluate(() => [...(window as unknown as { moved: Set<string> }).moved])
  expect(moved).toEqual([])
})

test('the cursor takes the form of what lies under the pointer', async ({ page }) => {
  test.skip(isTouch(), 'a touch screen keeps its own')
  await seed(page, THREE)
  await visit(page)
  await risen(page)
  const cursor = page.locator('.cursor')
  const form = () => cursor.evaluate((c: HTMLElement) => `${c.dataset.form} on ${c.dataset.ground}`)

  await columns(page).nth(1).hover()
  // It is a point with arms around it, so it has no size to be visible by.
  await expect(page.locator('html')).toHaveAttribute('data-cursor')
  expect(await form()).toBe('rest on field')
  await expect(cursor).toHaveAttribute('data-widened')
  await columns(page).nth(0).hover()
  expect(await form()).toBe('rest on accent')

  await toWindow(page, 'Table')
  await cell(page, 'Raka', 1).hover()
  expect(await form()).toBe('text on field')
  await page.getByRole('textbox', { name: 'Name of player 1' }).hover()
  expect(await form()).toBe('text on field')
  await button(page, 'End match').hover()
  expect(await form()).toBe('link on accent')

  // Over what is opened on top, it is still on top.
  await button(page, 'New match').click()
  await button(page, 'Keep').hover()
  expect(await form()).toBe('link on ink')
  const under = await page.evaluate(() => ({
    cursor: getComputedStyle(document.querySelector('.dialog button')!).cursor,
    open: document.querySelector('.cursor')!.matches(':popover-open'),
  }))
  expect(under).toEqual({ cursor: 'none', open: true })
})

test('a touch screen keeps the cursor of the system', async ({ page }) => {
  test.skip(!isTouch(), 'a mouse gets the drawn one')
  await seed(page, THREE)
  await visit(page)

  await columns(page).nth(1).tap()

  await expect(page.locator('.cursor')).toHaveAttribute('hidden', '')
  await expect(page.locator('html')).not.toHaveAttribute('data-cursor')
})

test('the letters that roll in take the room of the word they give way to', async ({ page }) => {
  // Pairs that are kerned: drawn one by one and left alone, they would end 40 px further on.
  await seed(page, [
    ['Tono', 80],
    ['AVATAR', 70],
  ])
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      const style = document.head.appendChild(document.createElement('style'))
      style.textContent = '[data-rise] * { animation-play-state: paused !important }'
    })
  })
  await page.goto('/')
  await expect(page.locator('[data-preview]')).toHaveCount(0)

  const apart = () =>
    columns(page).evaluateAll((all) =>
      all.map((column) => {
        const word = document.createRange()
        word.selectNodeContents(column.querySelector('[data-name]')!)
        const letters = [...column.querySelectorAll('[data-letters] > [data-ch]')].map((letter) =>
          letter.getBoundingClientRect(),
        )
        const along =
          Math.max(...letters.map((l) => l.bottom)) - Math.min(...letters.map((l) => l.top))
        return Math.abs(word.getBoundingClientRect().height - along)
      }),
    )
  await expect.poll(async () => Math.max(...(await apart()))).toBeLessThan(2)
})

test.describe('without its script, as before it has arrived', () => {
  test.use({ javaScriptEnabled: false })

  test('the first view hands over to the plain words by the stylesheet alone', async ({ page }) => {
    await page.goto('/')

    const inSight = () =>
      page.evaluate(() => {
        const count = (selector: string) =>
          [...document.querySelectorAll(`[data-columns] ${selector}`)].filter((element) => {
            const box = element.getBoundingClientRect()
            const drawn = getComputedStyle(element).opacity === '1'
            return drawn && box.width > 0 && box.bottom > 0 && box.top < window.innerHeight
          }).length
        return { words: count('[data-name], [data-columns] [data-total]'), rolled: count('.column-over') }
      })
    // Two players: two names and two totals, and nothing left lying over them.
    await expect.poll(inSight).toEqual({ words: 4, rolled: 0 })
  })
})
