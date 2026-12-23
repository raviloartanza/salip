import { expect, type Page, test } from '@playwright/test'
import {
  button,
  cell,
  blocks,
  dock,
  drawnTogether,
  enter,
  errorsOf,
  isTouch,
  leaveScores,
  openCard,
  openTable,
  pad,
  risen,
  seed,
  standings,
  stay,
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
      seen.slid ||= document.querySelector('.board-scroll[data-motion]') !== null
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
  await expect(page.locator('[data-motion], .board-ghost')).toHaveCount(0)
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

test('sends the block through each row that got a score, on a copy that leaves with it', async ({
  page,
}) => {
  const errors = errorsOf(page)
  await page.addInitScript(() => {
    localStorage.setItem('salip.after-round', 'off')
    const seen = { copies: new Set<Element>(), flaps: 0 }
    Object.assign(window, { seen })
    new MutationObserver(() => {
      for (const copy of document.querySelectorAll('.row-sweep')) seen.copies.add(copy)
      // A flap that flipped on the copy too would cost every frame twice.
      seen.flaps += document.querySelectorAll('.row-sweep .flap-over').length
    }).observe(document, { subtree: true, childList: true })
  })
  await seed(page, THREE)
  await openTable(page)
  await page.waitForLoadState('networkidle')

  await enter(page, 'Dina', 2, 5)
  await enter(page, 'Bimo', 2, 1)
  await leaveScores(page)

  // Raka got none, and leads as before.
  await expect
    .poll(() =>
      page.evaluate(() =>
        [...(window as unknown as { seen: { copies: Set<Element> } }).seen.copies].map(
          (copy) => copy.querySelectorAll('tbody tr > *')[1].querySelector('input')!.value,
        ),
      ),
    )
    .toEqual(['Dina', 'Bimo'])
  expect(await page.evaluate(() => (window as unknown as { seen: { flaps: number } }).seen.flaps)).toBe(
    0,
  )
  await expect(page.locator('[data-motion], .row-sweep')).toHaveCount(0)
  await expect(page.locator('tbody tr[data-player]')).toHaveCount(3)
  expect(errors).toEqual([])
})

test('keeps rank, name, and total in place while a settle takes the board a round on', async ({
  page,
}) => {
  const errors = errorsOf(page)
  await stay(page)
  await seed(page, THREE, { roundCount: 10 })
  await openTable(page)
  await page.waitForLoadState('networkidle')

  await cell(page, 'Raka', 2).focus()
  await page.keyboard.type('1\n2\n40')
  // The farthest the rank stands from the board's left edge while the rows move.
  await page.evaluate(() => {
    const board = document.querySelector('.board-scroll')!
    const seen = { settled: false, astray: 0 }
    Object.assign(window, { seen })
    const look = () => {
      const rank = board.querySelector('tbody tr[data-player] > td')!
      if (board.hasAttribute('data-motion')) {
        seen.settled = true
        const astray = rank.getBoundingClientRect().left - board.getBoundingClientRect().left
        seen.astray = Math.max(seen.astray, Math.abs(astray))
      }
      requestAnimationFrame(look)
    }
    look()
  })
  await page.keyboard.press('Enter')

  const seen = () =>
    page.evaluate(
      () => (window as unknown as { seen: { settled: boolean; astray: number } }).seen,
    )
  await expect.poll(async () => (await seen()).settled).toBe(true)
  await expect(page.locator('[data-motion]')).toHaveCount(0)
  expect((await seen()).astray).toBeLessThan(2)
  expect(errors).toEqual([])
})

// "−3" comes to "2": the figure that leaves must take no room, or the name beside it is squeezed.
test('keeps a name whole while a total that loses a figure rolls', async ({ page }) => {
  const errors = errorsOf(page)
  // A name long enough to fill its line on every screen.
  await seed(page, [
    ['Christopher Alex', -3],
    ['Dina', 1],
    ['Sari', 2],
  ])
  await visit(page)
  await risen(page)
  await page.waitForLoadState('networkidle')
  await toTable(page)
  await enter(page, 'Christopher Alex', 2, 5)
  await leaveScores(page)
  await page.evaluate(() => {
    const seen = { names: 0, cut: [] as string[] }
    Object.assign(window, { seen })
    const look = () => {
      for (const name of document.querySelectorAll('.stage .line-name > [data-name]')) {
        seen.names++
        if (name.scrollWidth > name.clientWidth + 1) seen.cut.push(name.textContent!)
      }
      requestAnimationFrame(look)
    }
    look()
  })

  await toWindow(page, 'Scoreboard')

  const seen = () =>
    page.evaluate(() => (window as unknown as { seen: { names: number; cut: string[] } }).seen)
  await expect.poll(async () => (await seen()).names).toBeGreaterThan(0)
  await expect(page.locator('.stage')).toHaveCount(0)
  expect([...new Set((await seen()).cut)]).toEqual([])
  expect(errors).toEqual([])
})

const THREE: [string, ...number[]][] = [
  ['Raka', 30],
  ['Dina', 20],
  ['Bimo', 10],
]

/** Holds everything that moves half way: CSS and browser animations, and GSAP's with the clock. */
const holdMidway = (page: Page) =>
  page.evaluate(() =>
    document.getAnimations().forEach((animation) => {
      animation.pause()
      animation.currentTime = Number(animation.effect!.getComputedTiming().activeDuration) / 2
    }),
  )

const stopClock = async (page: Page) =>
  page.clock.pauseAt((await page.evaluate(() => Date.now())) + 100)

/** To a match with scores on the Table, with the clock in the test's hands. */
async function table(page: Page) {
  await seed(page, THREE)
  await page.clock.install()
  await openTable(page)
  // The motion arrives when the browser is idle.
  await page.waitForLoadState('networkidle')
}

test('takes a score at once while the frame travels, the rows settle, and a round comes in', async ({
  page,
}) => {
  test.skip(isTouch(), 'the pad writes there')
  const errors = errorsOf(page)
  await table(page)
  const grid = page.locator('.board-scroll')
  await cell(page, 'Raka', 1).click()

  // The open flap arrives.
  await cell(page, 'Bimo', 2).click()
  await holdMidway(page)
  await page.keyboard.type('50')
  await expect(cell(page, 'Bimo', 2)).toHaveValue('50')

  // The next round settles this one, and Bimo's row climbs past the others.
  await stopClock(page)
  await cell(page, 'Raka', 3).click({ force: true })
  await expect(grid).toHaveAttribute('data-motion')
  await page.keyboard.type('7')
  await expect(cell(page, 'Raka', 3)).toHaveValue('7')

  // A settle while one is running sends it to its end.
  await cell(page, 'Dina', 2).click({ force: true })
  await page.keyboard.type('90')
  await expect(cell(page, 'Dina', 2)).toHaveValue('90')
  await page.clock.runFor(1000)
  await expect(grid).not.toHaveAttribute('data-motion')

  // A round's column comes in. The total still stands where it opens, and the keys reach it.
  await openCard(page, 'Match')
  await stopClock(page)
  await button(page, 'More rounds').click()
  await expect(grid).toHaveAttribute('data-motion')
  // A press beside the card closes it, and reaches what was pressed.
  await cell(page, 'Raka', 5).click({ force: true })
  await page.keyboard.press('ArrowRight')
  await page.keyboard.type('4')
  await expect(cell(page, 'Raka', 6)).toHaveValue('4')
  await page.clock.runFor(1000)

  await expect(page.locator('[data-motion], .board-ghost')).toHaveCount(0)
  await expect(cell(page, 'Raka', 6)).toHaveValue('4')
  expect(errors).toEqual([])
})

test('takes a score from the pad at once while it rises, and while the rows settle', async ({
  page,
}) => {
  test.skip(!isTouch(), 'a laptop types')
  const errors = errorsOf(page)
  await table(page)
  const key = (name: string) => pad(page).getByRole('button', { name, exact: true })

  // The pad rises.
  await cell(page, 'Bimo', 2).tap()
  await holdMidway(page)
  await key('5').tap({ force: true })
  // The rows that are still below the edge take a press once they have risen.
  await page.evaluate(() => document.getAnimations().forEach((animation) => animation.play()))
  await key('0').tap()
  await expect(cell(page, 'Bimo', 2)).toHaveValue('50')
  await page.clock.runFor(1000)

  // Another round settles this one, and Bimo's row climbs. A phone shows one round at a time, so
  // the first is brought back into view.
  await page.locator('.board-scroll').evaluate((board) => (board.scrollLeft = 0))
  await stopClock(page)
  await cell(page, 'Raka', 1).tap({ force: true })
  await expect(page.locator('.board-scroll')).toHaveAttribute('data-motion')
  await holdMidway(page)
  await key('7').tap({ force: true })
  await expect(cell(page, 'Raka', 1)).toHaveValue('7')
  await page.clock.runFor(1000)

  await expect(page.locator('[data-motion]')).toHaveCount(0)
  await expect(cell(page, 'Raka', 1)).toHaveValue('7')
  expect(errors).toEqual([])
})

test('a player is removed without the table scrolling or cutting off its rows', async ({ page }) => {
  await seed(page, THREE)
  await page.clock.install()
  await openTable(page)
  await page.waitForLoadState('networkidle')
  await page.getByRole('textbox', { name: 'Name of player 1' }).focus()
  await stopClock(page)

  await button(page, 'Remove Raka').click()

  const grid = page.locator('.board-scroll')
  await expect(grid).toHaveAttribute('data-motion')
  const over = () => grid.evaluate((g) => [g.scrollHeight - g.clientHeight, g.scrollTop])
  expect(await over()).toEqual([0, 0])
  await page.clock.runFor(1000)
  await expect(grid).not.toHaveAttribute('data-motion')
  expect(await over()).toEqual([0, 0])
})

/** The list as it is drawn, with every style that is on it. */
const drawn = (page: Page) => page.locator('[data-blocks]').evaluate((list) => list.outerHTML)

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
  await expect(blocks(page)).toHaveCount(3)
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
  await expect(page.locator('.before, .stage, [data-blocks][data-rise]')).toHaveCount(0)
  const moved = await page.evaluate(() => [...(window as unknown as { moved: Set<string> }).moved])
  expect(moved).toEqual([])
})

test('the cursor turns to "\u00d7" over what can be pressed or typed into', async ({ page }) => {
  test.skip(isTouch(), 'a touch screen keeps its own')
  await seed(page, THREE)
  await visit(page)
  await risen(page)
  const cursor = page.locator('.cursor')
  const form = () => cursor.getAttribute('data-form')

  // Nothing on the Scoreboard can be pressed.
  await blocks(page).nth(1).hover()
  // It is a point with arms around it, so it has no size to be visible by.
  await expect(page.locator('html')).toHaveAttribute('data-cursor')
  expect(await form()).toBe('plus')
  await dock(page).getByRole('button', { name: 'Table' }).hover()
  expect(await form()).toBe('cross')

  await toWindow(page, 'Table')
  await cell(page, 'Raka', 1).hover()
  expect(await form()).toBe('cross')
  await page.getByRole('textbox', { name: 'Name of player 1' }).hover()
  expect(await form()).toBe('cross')
  await page.getByRole('columnheader', { name: 'Player' }).hover()
  expect(await form()).toBe('plus')

  // Over what is opened on top, it is still on top.
  await openCard(page, 'Match')
  await button(page, 'Empty').hover()
  expect(await form()).toBe('cross')
  const under = await page.evaluate(() => ({
    cursor: getComputedStyle(document.querySelector('.card button')!).cursor,
    open: document.querySelector('.cursor')!.matches(':popover-open'),
  }))
  expect(under).toEqual({ cursor: 'none', open: true })
})

test('the cursor leaves with the toggle that draws together, and a movement brings both back', async ({
  page,
}) => {
  test.skip(isTouch(), 'a touch screen keeps its own')
  await seed(page, THREE)
  await visit(page)
  await risen(page)
  await page.mouse.move(100, 100)
  const cursor = page.locator('.cursor')
  await expect(cursor).not.toHaveAttribute('data-away')

  await drawnTogether(page, true)
  await expect(cursor).toHaveAttribute('data-away', '')
  await page.mouse.move(120, 100)

  await expect(cursor).not.toHaveAttribute('data-away')
  await drawnTogether(page, false)
})

test('a touch screen keeps the cursor of the system', async ({ page }) => {
  test.skip(!isTouch(), 'a mouse gets the drawn one')
  await seed(page, THREE)
  await visit(page)

  await blocks(page).nth(1).tap()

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
    blocks(page).evaluateAll((all) =>
      all.map((block) => {
        const word = document.createRange()
        word.selectNodeContents(block.querySelector('[data-name]')!)
        const letters = [...block.querySelectorAll('[data-letters] > [data-ch]')].map((letter) =>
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
          [...document.querySelectorAll(`[data-blocks] ${selector}`)].filter((element) => {
            const box = element.getBoundingClientRect()
            const drawn = getComputedStyle(element).opacity === '1'
            return drawn && box.width > 0 && box.bottom > 0 && box.top < window.innerHeight
          }).length
        return { words: count('[data-name], [data-blocks] [data-total]'), rolled: count('.over') }
      })
    // Two players: two names and two totals, and nothing left lying over them.
    await expect.poll(inSight).toEqual({ words: 4, rolled: 0 })
  })
})
