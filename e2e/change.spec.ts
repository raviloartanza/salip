// The change of window (DESIGN.md, Effects): the lines of the blocks become the rows of the board
// and stand up again, pressed or dragged.
import { expect, type Page, test } from '@playwright/test'
import {
  errorsOf,
  isTouch,
  openCard,
  openTable,
  risen,
  seed,
  stir,
  switched,
  toggle,
  visit,
} from './support'

const THREE: [string, ...number[]][] = [
  ['Raka', 30],
  ['Dina', 20],
  ['Bimo', 10],
]

async function scoreboard(page: Page) {
  await seed(page, THREE)
  await visit(page)
  await risen(page)
  // The motion arrives when the browser is idle.
  await page.waitForLoadState('networkidle')
  await stir(page)
}

const current = (page: Page, name: 'Scoreboard' | 'Table') =>
  expect(toggle(page).getByRole('button', { name })).toHaveAttribute('aria-current', 'true')

/** A finger on a touch screen, and the mouse elsewhere. */
async function hand(page: Page) {
  if (!isTouch()) {
    return {
      down: async (x: number, y: number) => {
        await page.mouse.move(x, y)
        await page.mouse.down()
      },
      move: (x: number, y: number) => page.mouse.move(x, y, { steps: 4 }),
      up: () => page.mouse.up(),
    }
  }
  const session = await page.context().newCDPSession(page)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number, y?: number) =>
    session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: x === undefined ? [] : [{ x, y: y! }],
    })
  return {
    down: (x: number, y: number) => touch('touchStart', x, y),
    move: (x: number, y: number) => touch('touchMove', x, y),
    up: () => touch('touchEnd'),
  }
}

/** Takes the toggle by the logo and drags it `part` of the way from one word to the other. */
async function drag(page: Page, part: number) {
  const logo = (await page.locator('.dock-logo').boundingBox())!
  const word = (await page.locator('.dock-word').first().boundingBox())!
  const [x, y] = [logo.x + logo.width / 2, logo.y + logo.height / 2]
  const held = await hand(page)
  await held.down(x, y)
  const to = x + (logo.width + word.width) * part
  await held.move((x + to) / 2, y)
  await held.move(to, y)
  return async () => {
    // At rest as it is let go: nothing is thrown.
    await page.waitForTimeout(250)
    await held.up()
  }
}

test('the toggle dragged brings the other window along, to fall back or over', async ({ page }) => {
  const errors = errorsOf(page)
  await scoreboard(page)

  const short = await drag(page, 0.3)
  await expect(page.locator('.windows[data-morph="playing"] > .morph')).toHaveCount(1)
  await short()
  await switched(page)

  await current(page, 'Scoreboard')
  await expect(page.getByRole('table')).toHaveCount(0)
  await expect(page.locator('.morph, [data-morph]')).toHaveCount(0)

  await stir(page)
  await (await drag(page, 0.7))()
  await switched(page)

  await current(page, 'Table')
  await expect(page.getByRole('table')).toBeVisible()
  await expect(page.locator('.morph, [data-morph]')).toHaveCount(0)

  await (await drag(page, -0.7))()
  await switched(page)

  await current(page, 'Scoreboard')
  expect(errors).toEqual([])
})

test('under reduced motion a drag changes the window only as it is let go', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await scoreboard(page)

  const drawn = () =>
    page
      .locator('.dock-word, .dock-copy, .dock-logo')
      .evaluateAll((all) =>
        all.map((each) => `${getComputedStyle(each).fontStretch} ${getComputedStyle(each).rotate}`),
      )
  const atRest = await drawn()
  // Nothing reaches for a pointer that is on the other word.
  if (!isTouch()) {
    await toggle(page).getByRole('button', { name: 'Table' }).hover()
    expect(await drawn()).toEqual(atRest)
    await stir(page)
  }

  const release = await drag(page, 0.8)
  // The block stays with the finger, and no letter widens and nothing turns on its way.
  expect(await drawn()).toEqual(atRest)
  await expect(page.locator('.morph')).toHaveCount(0)
  await expect(page.getByRole('table')).toHaveCount(0)
  await release()

  await expect(page.getByRole('table')).toBeVisible()
  await current(page, 'Table')
})

/** How far each name on the stage is from where the page itself has it, at the change's `at`. */
const astray = (page: Page, at: 'start' | 'end', names: string) =>
  page.evaluate(
    ([at, names]) => {
      const stage = document.querySelector('.morph')!
      const animations = document.getAnimations()
      for (const animation of animations) {
        animation.pause()
        animation.currentTime =
          at === 'start' ? 0 : Number(animation.effect!.getComputedTiming().endTime)
      }
      const middle = (box: DOMRect) => [box.x + box.width / 2, box.y + box.height / 2]
      // Of the two copies of a name, the one that is seen.
      const drawn = [...stage.querySelectorAll('.morph-mover[data-part="name"]')].map((mover) =>
        [...mover.children].find((copy) => Number(getComputedStyle(copy).opacity) === 1)!,
      )
      return [...document.querySelectorAll(names)].map((name, i) => {
        const range = document.createRange()
        // A field's words are not text nodes: they stand at its start, at the middle of its height.
        const field = name instanceof HTMLInputElement
        if (!field) range.selectNodeContents(name)
        const own = (field ? name : range).getBoundingClientRect()
        const copy = drawn[i].getBoundingClientRect()
        if (field) {
          const start = own.x + parseFloat(getComputedStyle(name).paddingLeft)
          return Math.hypot(copy.x - start, middle(copy)[1] - middle(own)[1])
        }
        const [a, b] = [middle(copy), middle(own)]
        return Math.hypot(a[0] - b[0], a[1] - b[1])
      })
    },
    [at, names],
  )

test('each line starts where its block has it and ends where its row has it', async ({ page }) => {
  const errors = errorsOf(page)
  await scoreboard(page)

  // Held at its first frame by the hand, a little over the threshold of a drag.
  await drag(page, 0.05)
  await expect(page.locator('.morph')).toHaveCount(1)

  const start = await astray(page, 'start', '.window > .board [data-blocks] [data-name]')
  expect(start).toHaveLength(3)
  expect(Math.max(...start)).toBeLessThan(3)
  const end = await astray(page, 'end', '.station tbody tr[data-player] input[data-name]')
  expect(end).toHaveLength(3)
  expect(Math.max(...end)).toBeLessThan(3)
  expect(errors).toEqual([])
})

test('a choice is dragged to the other word', async ({ page }) => {
  await openTable(page)
  await openCard(page, 'Match')
  const slider = page.getByRole('dialog').locator('.slider').first()
  // The card has arrived.
  await expect
    .poll(async () => (await slider.boundingBox())?.x)
    .toBe((await slider.boundingBox())?.x)
  await page.waitForTimeout(400)
  const box = (await slider.boundingBox())!
  const [x, y] = [box.x + box.width / 4, box.y + box.height / 2]
  const held = await hand(page)

  await held.down(x, y)
  await held.move(x + box.width / 4, y)
  await held.move(x + box.width / 2, y)
  await expect(page.getByRole('radio', { name: 'Highest wins' })).toBeChecked()
  await held.up()

  await expect(page.getByRole('radio', { name: 'Lowest wins' })).toBeChecked()
})
