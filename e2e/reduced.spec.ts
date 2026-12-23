// Under reduced motion nothing travels, rolls, or widens step by step (DESIGN.md, Motion), in any
// window and on the shared page: every part is looked at at every frame while something happens.
import { expect, type Page, test } from '@playwright/test'
import {
  act,
  address,
  button,
  enter,
  isTouch,
  leaveScores,
  panel,
  played,
  seed,
  switched,
  toWindow,
  visit,
} from './support'

/** Long enough for all that the motion tokens of DESIGN.md could take. */
const SETTLED = 900

/**
 * Looks at every part at every frame: where it lies, how its letters are set, and what moves or
 * clips it. A part that changes at once is seen in few states, one that goes step by step in many:
 * even the quickest motion of DESIGN.md is some eight frames. Up to four states are changes that
 * come one after another, as when a share goes from live to stopping to stopped.
 */
async function watch(page: Page) {
  await page.addInitScript(() => {
    const seen = new Map<Element, string[]>()
    const animated = new Set<string>()
    let looking = true
    const look = () => {
      if (looking) {
        for (const element of document.querySelectorAll('body *')) {
          if (element.closest('.cursor, nextjs-portal') || !element.checkVisibility()) continue
          const { x, y, width, height } = element.getBoundingClientRect()
          const style = getComputedStyle(element)
          const state = [
            Math.round(x),
            Math.round(y),
            Math.round(width),
            Math.round(height),
            style.transform,
            style.translate,
            style.scale,
            style.rotate,
            style.clipPath,
            style.fontStretch,
          ].join(' ')
          const states = seen.get(element) ?? seen.set(element, []).get(element)!
          if (states.at(-1) !== state) states.push(state)
        }
        // What the browser plays itself, pseudo-elements among them.
        for (const animation of document.getAnimations()) {
          const effect = animation.effect as KeyframeEffect | null
          if (!effect || effect.target?.closest('.cursor')) continue
          const moves = [
            'transform',
            'translate',
            'scale',
            'rotate',
            'clipPath',
            'fontStretch',
            'fontWeight',
            'width',
            'height',
            'left',
            'top',
          ].filter((key) => effect.getKeyframes().some((frame) => key in frame))
          if (moves.length) animated.add(`${effect.target?.className} ${moves.join()}`)
        }
      }
      requestAnimationFrame(look)
    }
    Object.assign(window, {
      forget() {
        seen.clear()
        animated.clear()
        looking = true
      },
      moved() {
        looking = false
        const stepped = [...seen]
          .filter(([, states]) => states.length > 4)
          .map(([element, states]) => `${element.tagName} ${element.className}: ${states.length}`)
        return [...stepped, ...animated]
      },
    })
    addEventListener('DOMContentLoaded', look)
  })
}

type Watched = { forget(): void; moved(): string[] }

/** `happen` moves nothing step by step. */
async function still(page: Page, what: string, happen: () => Promise<unknown>) {
  await page.evaluate(() => (window as unknown as Watched).forget())
  await happen()
  await page.waitForTimeout(SETTLED)
  const moved = await page.evaluate(() => (window as unknown as Watched).moved())
  expect.soft(moved, what).toEqual([])
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await watch(page)
})

const THREE: [string, ...number[]][] = [
  ['Raka', 30],
  ['Dina', 20],
  ['Bimo', 10],
]

test('nothing moves step by step on the Scoreboard and the Table', async ({ page }) => {
  test.slow()
  // Its own address, so that the share it starts counts against no other test.
  await page.setExtraHTTPHeaders(address())
  await seed(page, THREE)
  await visit(page)
  await page.waitForTimeout(SETTLED)
  expect(await page.evaluate(() => (window as unknown as Watched).moved()), 'first view').toEqual([])

  const column = page.locator('.column').nth(1)
  await still(page, 'the column that answers', () =>
    isTouch() ? column.tap() : column.hover(),
  )
  await still(page, 'the navbar that leaves', () => page.waitForTimeout(3000))
  // Back before the next step, so that only what that step does is seen there.
  await page.keyboard.press('Shift')
  await still(page, 'the change to the Table', () => toWindow(page, 'Table'))

  if (isTouch()) {
    await still(page, 'the tab to Match', () => panel(page, 'Match'))
    await still(page, 'the tab to Table', () => panel(page, 'Table'))
  }
  await still(page, 'a score that is active', () => act(page, 'textbox', 'Raka, round 2'))
  await still(page, 'the frame to another score', () => act(page, 'textbox', 'Bimo, round 2'))
  await still(page, 'a score', async () => {
    if (isTouch()) await act(page, 'button', '9')
    else await page.keyboard.type('9')
  })
  await still(page, 'the settle of the rows', () => act(page, 'textbox', 'Dina, round 3'))
  if (isTouch()) await still(page, 'the pad that leaves', () => act(page, 'button', 'Done'))
  await still(page, 'the rule under a name', () => act(page, 'textbox', 'Name of player 1'))
  await still(page, 'a player that comes', () => act(page, 'button', 'Add player'))
  await still(page, 'a player that goes', async () => {
    await page.getByRole('textbox', { name: 'Name of player 4' }).focus()
    await act(page, 'button', 'Remove Player 4')
  })

  await panel(page, 'Match')
  await still(page, 'the choice of the win rule', () => act(page, 'radio', 'Lowest wins'))
  await still(page, 'a round more', () => act(page, 'button', 'More rounds'))
  await still(page, 'a round less', () => act(page, 'button', 'Fewer rounds'))
  await still(page, 'the question before the end', () => act(page, 'button', 'End match'))
  await still(page, 'the question taken back', () => act(page, 'button', 'Keep playing'))

  await panel(page, 'Display')
  await still(page, 'the choice of the theme mode', () => act(page, 'radio', 'Dark'))
  await still(page, 'the choice of the theme mode, back', () => act(page, 'radio', 'System'))
  await still(page, 'the code of a share', async () => {
    await act(page, 'button', 'Start sharing')
    await expect(page.getByText('Live', { exact: true })).toBeVisible()
  })
  if (!isTouch()) {
    await still(page, 'a plain button under the pointer', () =>
      button(page, 'Copy link').hover(),
    )
  }
  await still(page, 'the code that leaves', () => act(page, 'button', 'Stop sharing'))

  await panel(page, 'Match')
  if (!isTouch()) {
    await still(page, 'the icon that steps', () => button(page, 'Export CSV').hover())
    await still(page, 'the arrow of the main button', () => button(page, 'End match').hover())
  }
  await still(page, 'a file that cannot be read', () =>
    page.locator('input[type="file"]').setInputFiles({
      name: 'bad.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('nothing'),
    }),
  )
  await still(page, 'the message that leaves', () => act(page, 'button', 'Dismiss'))
  await still(page, 'the change back to the Scoreboard', () => toWindow(page, 'Scoreboard'))

  await toWindow(page, 'Table')
  await panel(page, 'Match')
  await act(page, 'button', 'End match')
  await still(page, 'the finale', async () => {
    await page.getByRole('dialog').getByRole('button', { name: 'End match' }).click()
    await switched(page)
  })
  await expect(page.getByRole('list', { name: 'Final standings' })).toBeVisible()
})

test('nothing moves step by step on the shared page', async ({ page, browser }) => {
  test.slow()
  await page.setExtraHTTPHeaders(address())
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await seed(page, THREE)
  await visit(page)
  await toWindow(page, 'Table')
  await panel(page, 'Display')
  await act(page, 'button', 'Start sharing')
  await expect(page.getByText('Live', { exact: true })).toBeVisible()
  const link = `http://${await page.getByTestId('share-link').textContent()}`
  const context = await browser.newContext({
    extraHTTPHeaders: address(),
    reducedMotion: 'reduce',
    viewport: page.viewportSize(),
    hasTouch: isTouch(),
  })
  const watching = await context.newPage()
  await watch(watching)
  await watching.goto(link)
  await expect(watching.locator('.column')).toHaveCount(3)
  await watching.waitForTimeout(SETTLED)

  await still(watching, 'a press of the bar', () => button(watching, 'Theme').click())
  await watching.keyboard.press('Escape')
  await still(watching, 'the bar that leaves', () => watching.waitForTimeout(3000))
  await watching.keyboard.press('Shift')

  // What the operator does, as it arrives here.
  await panel(page, 'Table')
  await still(watching, 'a column that opens', async () => {
    await act(page, 'button', 'Add player')
    await expect(watching.locator('.column')).toHaveCount(4)
  })
  await still(watching, 'a column that closes', async () => {
    await page.getByRole('textbox', { name: 'Name of player 4' }).focus()
    await act(page, 'button', 'Remove Player 4')
    await expect(watching.locator('.column')).toHaveCount(3)
  })
  await still(watching, 'an overtake with a new leader', async () => {
    await enter(page, 'Bimo', 2, 90)
    await leaveScores(page)
    await expect(watching.locator('.column').first()).toContainText('Bimo')
  })
  await panel(page, 'Match')
  await act(page, 'button', 'End match')
  await still(watching, 'the finale', async () => {
    await page.getByRole('dialog').getByRole('button', { name: 'End match' }).click()
    await expect(watching.getByRole('list', { name: 'Final standings' })).toBeVisible()
  })
  // The operator has not asked for less motion, and watches the finale to its end.
  await played(page)
  await toWindow(page, 'Table')
  await panel(page, 'Display')

  await still(watching, 'the heading that follows the standings', async () => {
    await act(page, 'button', 'Stop sharing')
    await expect(watching.getByRole('heading', { name: 'Sharing ended' })).toBeVisible()
  })
  await context.close()
})
