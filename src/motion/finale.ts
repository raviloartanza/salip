// The finale (DESIGN.md, Effects: Finale). React has drawn the last picture over the lanes; this
// plays the way to it: the lanes struck from the last rank up, the hold, the champion's yellow
// growing from its lane until it fills the screen, and the standings coming in along the bottom.
import { formatScore } from '@/match/standings'
import type { finaleOrder } from '@/scoreboard/lanes'
import { gsap, motionTokens } from './setup'
import { BLADE, COUNT_UP, FADE, finaleSchedule, ROWS_IN, type Strike } from './timing'
import { reducedMotion } from './tokens'

/** How many numbers a total passes on the way up: each one written is a layout. */
const COUNT_STEPS = 30
/** A lane that is struck tips forward as it falls. */
const TIP = 4

const all = (root: ParentNode, selector: string) => [...root.querySelectorAll<HTMLElement>(selector)]

/** A champion's slice of the yellow: where it starts, how high it is, and where its cut ends. */
type Slice = { top: number; height: number; foot: number }

/** One shape of several upright-backed slices, each cut at 45 degrees. They join along the left. */
const cut = (slices: Slice[]) =>
  `polygon(${slices
    .map(
      ({ top, height, foot }) =>
        `0 ${top}px, ${foot - height}px ${top}px, ${foot}px ${top + height}px, 0 ${top + height}px`,
    )
    .join(', ')})`

/** What moves an element that stands at `to` back to where `from` stands, its size by its letters. */
function fromPlace(from: HTMLElement, to: HTMLElement) {
  const [was, is] = [from, to].map((element) => element.getBoundingClientRect())
  const size = (element: HTMLElement) => parseFloat(getComputedStyle(element).fontSize)
  return {
    x: was.left - is.left,
    y: was.top + was.height / 2 - (is.top + is.height / 2),
    scale: size(from) / size(to),
    transformOrigin: '0% 50%',
  }
}

/** Play the finale on `board`. Returns what takes it to its end. */
export function finale(
  board: HTMLElement,
  order: ReturnType<typeof finaleOrder>,
  done: () => void,
): () => void {
  const stage = board.querySelector<HTMLElement>('[data-final]')!
  const lanes = new Map(
    all(board, '.lanes-list > [data-lane]').map((lane) => [lane.dataset.lane!, lane]),
  )
  const bands = all(stage, '[data-champion]')
  const names = all(stage, '[data-champion-name] > span')
  const totals = all(stage, '[data-champion-total]')
  const labels = all(stage, '.final-label')
  const foot = stage.querySelector<HTMLElement>('.final-foot')!
  const rows = all(stage, '[data-final-row]')
  const written = totals.map((total) => total.textContent!)

  board.dataset.motion = 'finale'
  const timeline = gsap.timeline()
  const skip = (event: Event) => {
    // The key that skips does nothing else.
    if (event instanceof KeyboardEvent && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault()
    }
    finish()
  }
  const skippers = ['keydown', 'pointerdown'] as const
  let over = false
  function finish() {
    if (over) return
    over = true
    timeline.kill()
    skippers.forEach((event) => window.removeEventListener(event, skip, true))
    stage.style.clipPath = ''
    gsap.set([stage, foot, ...labels, ...names, ...totals, ...rows], {
      clearProps: 'transform,transformOrigin,opacity',
    })
    for (const lane of lanes.values()) {
      delete lane.dataset.struck
      gsap.set([lane, lane.querySelector('.lane-strike')], {
        clearProps: 'transform,transformOrigin,opacity,visibility',
      })
    }
    totals.forEach((total, index) => {
      total.style.minWidth = ''
      total.firstChild!.nodeValue = written[index]
    })
    delete board.dataset.motion
    done()
  }

  if (reducedMotion()) {
    // The last picture, and nothing that travels.
    timeline.fromTo(stage, { opacity: 0 }, { opacity: 1, duration: FADE, onComplete: finish })
    return finish
  }

  const tokens = motionTokens()
  const when = finaleSchedule(order.early.length, order.last.length > 0, tokens)
  const frame = board.getBoundingClientRect()
  const width = board.clientWidth
  const height = board.clientHeight
  /** A lane as it stands, in the board's own coordinates. */
  const placeOf = (lane: HTMLElement) => {
    const box = lane.getBoundingClientRect()
    const content = lane.querySelector('.lane-content')!.getBoundingClientRect()
    return { top: box.top - frame.top, height: box.height, foot: content.right - frame.left }
  }

  function strike(ids: string[], { at, falls, fall }: Strike) {
    for (const id of ids) {
      const lane = lanes.get(id)!
      const blade = lane.querySelector<HTMLElement>('.lane-strike')!
      const place = placeOf(lane)
      const length = lane.querySelector<HTMLElement>('.lane-content')!.offsetWidth
      timeline.call(() => void (lane.dataset.struck = ''), [], at)
      // It comes from the screen's edge and stays in the lane it has cut.
      timeline.fromTo(
        blade,
        { x: -lane.offsetLeft - place.height },
        { x: length * 0.62, duration: BLADE, ease: 'salip-quick', immediateRender: false },
        at,
      )
      timeline.to(
        lane,
        {
          // Past the foot of the screen, so that what is seen of the fall only gathers speed.
          y: (height - place.top + place.height) * 1.6,
          rotation: TIP,
          transformOrigin: '0% 50%',
          duration: fall * 1.3,
          ease: 'salip-cut',
        },
        falls,
      )
      timeline.set(lane, { autoAlpha: 0 }, falls + fall * 1.3)
    }
  }
  order.early.forEach((ids, index) => strike(ids, when.strikes[index]))
  if (when.runnerUp) strike(order.last, when.runnerUp)

  // The champion's yellow grows from the lane it is until its slice and the others fill the screen.
  const champions = bands.map((band) => lanes.get(band.dataset.champion!)!)
  const from = champions.map(placeOf)
  const slices = from.map((slice) => ({ ...slice }))
  const share = height / slices.length
  const draw = () => (stage.style.clipPath = cut(slices))
  stage.style.clipPath = 'polygon(0 0, 0 0, 0 0)'
  timeline.call(
    () => {
      draw()
      gsap.set(champions, { autoAlpha: 0 })
    },
    [],
    when.grow,
  )
  slices.forEach((slice, index) =>
    timeline.to(
      slice,
      {
        top: index * share,
        height: share,
        foot: width + share,
        duration: tokens.surge,
        ease: 'salip-surge',
        onUpdate: draw,
      },
      when.grow,
    ),
  )
  timeline.call(() => void (stage.style.clipPath = ''), [], when.grow + tokens.surge)

  // The name and the total travel from the lane to their places, and the total runs up from zero.
  // A new object each time: GSAP writes the starting place into the one it is given.
  const surge = () => ({ x: 0, y: 0, scale: 1, duration: tokens.surge, ease: 'salip-surge' })
  champions.forEach((lane, index) => {
    const part = (selector: string) => lane.querySelector<HTMLElement>(selector)!
    timeline.fromTo(names[index], fromPlace(part('[data-name]'), names[index]), surge(), when.grow)
    timeline.fromTo(totals[index], fromPlace(part('[data-total]'), totals[index]), surge(), when.grow)
  })
  // A total keeps the room of its final figure while it runs up: a name fitted meanwhile, as the
  // board does when it is first observed, would grow into it.
  totals.forEach((total) => (total.style.minWidth = `${total.offsetWidth}px`))
  const run = { done: 0 }
  let shown = -1
  const count = () => {
    const step = Math.round(run.done * COUNT_STEPS)
    if (step === shown) return
    shown = step
    totals.forEach((total, index) => {
      const to = Number(written[index].replace('−', '-'))
      total.firstChild!.nodeValue = formatScore(Math.round((to * step) / COUNT_STEPS))
    })
  }
  count()
  timeline.to(run, { done: 1, duration: COUNT_UP, ease: 'salip-surge', onUpdate: count }, when.total)

  // The standings slide up from the foot of the screen, and their rows in from the left.
  timeline.fromTo(
    foot,
    { yPercent: 100 },
    { yPercent: 0, duration: tokens.cut, ease: 'salip-cut' },
    when.standings,
  )
  timeline.fromTo(
    rows,
    { x: -48, opacity: 0 },
    {
      x: 0,
      opacity: 1,
      duration: tokens.quick,
      ease: 'salip-quick',
      stagger: { amount: ROWS_IN },
    },
    when.standings + tokens.cut - tokens.quick,
  )
  timeline.fromTo(
    labels,
    { opacity: 0 },
    { opacity: 1, duration: tokens.quick },
    when.grow + tokens.surge,
  )

  timeline.call(finish, [], when.end)
  skippers.forEach((event) => window.addEventListener(event, skip, true))
  return finish
}
