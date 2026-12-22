'use client'

// The settle on the Scoreboard: Overtake, Leader takeover, and lanes that join or leave. React has
// drawn the new standings; this plays the way there from what was on the screen. It also starts the
// finale (finale.ts), so that whatever ends a settle ends that too.
import { type Ref, type RefObject, useImperativeHandle, useRef } from 'react'
import type { Snapshot, Standing } from '@/match/model'
import { formatScore } from '@/match/standings'
import { changes, type finaleOrder } from '@/scoreboard/lanes'
import { finale } from './finale'
import { gsap, motionTokens, useGSAP } from './setup'
import { COUNT, crossingStarts, FADE, FLASH, OPEN, settleSchedule } from './timing'
import { onPhone, reducedMotion } from './tokens'

/** A lane as the layout has it: its box, the front of its content, and the size of its letters. */
type Box = {
  top: number
  left: number
  width: number
  height: number
  front: number
  /** From the end of the total to the front, which is what the cut takes at this height. */
  clear: number
  nameSize: number
  /** How wide the name's own box is, which is what the clip counts from. */
  nameWidth: number
  totalSize: number
  scoreWidth: number
  /** The width of the name's letters, in percent. */
  stretch: number
  /** How wide the name itself is, within its box. */
  textWidth: number
}

/** The same in the list's own coordinates, which is what travels. */
type Shape = {
  center: number
  height: number
  back: number
  foot: number
  clear: number
  nameSize: number
  totalSize: number
}

export type BoardBefore = Map<string, Box & { copy: HTMLElement }>
export type BoardPlay = { from: Snapshot; to: Snapshot; before: BoardBefore }
export type BoardHandle = {
  /** What is on the screen now, after the running motion has been taken to its end. */
  capture(): BoardBefore
  play(play: BoardPlay): void
  /** Play the way to the last picture, which has been drawn over the lanes. */
  finale(order: ReturnType<typeof finaleOrder>, done: () => void): void
  finish(): void
}

type Lane = {
  element: HTMLElement
  /** The variables of the geometry are written on the parts that read them, so that a frame
   * restyles those and not the whole lane. */
  shape: HTMLElement
  slab: HTMLElement
  wipe: HTMLElement
  name: HTMLElement
  score: HTMLElement
  total: HTMLElement
  tag: HTMLElement
  row: Standing
  leader: boolean
  wasLeader: boolean
  oldRank: number | null
  climbs: boolean
  /** Only the length of the lane changes, so its shape slides instead of being cut anew. */
  slides: boolean
  /** Absent for a lane that was not on the screen. */
  before?: Box
  /** The stretch and the size that the fitting gave the name, to be given back. */
  fitted: string
  size: string
  /** The layout box the styles count from, and where the lane stands in it now. */
  box: Box
  at: Shape
}

const lanesOf = (board: HTMLElement) => [
  ...board.querySelectorAll<HTMLElement>('.lanes-list > [data-lane]'),
]

const part = (lane: HTMLElement, selector: string) => lane.querySelector<HTMLElement>(selector)!

function measure(element: HTMLElement): Box {
  const size = (of: HTMLElement) => parseFloat(getComputedStyle(of).fontSize)
  const name = part(element, '[data-name]')
  const score = part(element, '.lane-score')
  const front = part(element, '.lane-content').offsetWidth
  const text = document.createRange()
  text.selectNodeContents(name)
  return {
    top: element.offsetTop,
    left: element.offsetLeft,
    width: element.offsetWidth,
    height: element.offsetHeight,
    front,
    clear: front - score.offsetLeft - score.offsetWidth,
    nameSize: size(name),
    nameWidth: name.offsetWidth,
    totalSize: size(part(element, '[data-total]')),
    scoreWidth: score.offsetWidth,
    stretch: parseFloat(getComputedStyle(name).fontStretch),
    textWidth: text.getBoundingClientRect().width,
  }
}

const shapeOf = (box: Box): Shape => ({
  center: box.top + box.height / 2,
  height: box.height,
  back: box.left,
  foot: box.left + box.front,
  clear: box.clear,
  nameSize: box.nameSize,
  totalSize: box.totalSize,
})

/** The leader's look or everyone's: colour, ink, and whether the lane is open to the edges. */
function wear(element: HTMLElement, leader: boolean) {
  element.toggleAttribute('data-wide', leader)
  element.dataset.fill = element.dataset.ink = leader ? 'leader' : 'plain'
}

/** How many numbers a total passes on the way to its new value. */
const COUNT_STEPS = 14

const VARIABLES = ['--room', '--top', '--h', '--back', '--foot', '--grow', '--wipe']

/** Put a lane where `at` says, by transforms and clip paths alone. */
function draw({ element, shape, slab, name, score, tag, box, at, slides }: Lane) {
  element.style.transform = `translate3d(0, ${at.center - (box.top + box.height / 2)}px, 0)`
  if (slides) {
    shape.style.transform = `translate3d(${at.foot - (box.left + box.front)}px, 0, 0)`
  } else {
    shape.style.setProperty('--top', `${(box.height - at.height) / 2}px`)
    shape.style.setProperty('--h', `${at.height}px`)
    shape.style.setProperty('--back', `${at.back - box.left}px`)
    shape.style.setProperty('--foot', `${at.foot - box.left}px`)
    slab.style.setProperty('--grow', String(at.height / box.height))
  }
  // The total rides on the front edge, and the change too, though never past the screen.
  const foot = box.left + box.front
  const shift = at.foot - foot - (at.clear - box.clear)
  const screen = box.left + box.width
  const ahead = Math.min(at.foot, screen) - Math.min(foot, screen)
  const lower = (box.height - at.height) / 2
  // No bigger than the lane it stands on, while that is still on its way to its size.
  const small = Math.min(1, at.height / box.height)
  tag.style.transform = `translate3d(${ahead}px, ${lower}px, 0) scale(${small})`
  const sized = at.totalSize / box.totalSize
  score.style.transform = `translate3d(${shift}px, 0, 0) scale(${sized})`
  // The name gives way to the total.
  const grown = at.nameSize / box.nameSize
  name.style.transform = `scale(${grown})`
  const room = box.nameWidth + shift + (1 - sized) * box.scoreWidth
  const over = box.nameWidth - room / grown
  // Cut only when it would reach the name itself: a clip is painted anew at every step.
  name.style.clipPath =
    box.nameWidth - over < box.textWidth ? `inset(-0.2em ${over}px -0.2em 0)` : ''
}

export function BoardMotion({
  root,
  ref,
}: {
  root: RefObject<HTMLElement | null>
  ref: Ref<BoardHandle>
}) {
  const end = useRef<(() => void) | null>(null)
  // Leaving the panel stops the timeline and leaves the standings as they are.
  const { contextSafe } = useGSAP(() => () => end.current?.())

  useImperativeHandle(
    ref,
    () => {
      const finish = () => end.current?.()
      return {
        finish,
        capture() {
          finish()
          return new Map(
            lanesOf(root.current!).map((element) => [
              element.dataset.lane!,
              { ...measure(element), copy: element.cloneNode(true) as HTMLElement },
            ]),
          )
        },
        play: contextSafe((play: BoardPlay) => {
          end.current = settle(root.current!, play, () => (end.current = null))
        }),
        finale: contextSafe((order: ReturnType<typeof finaleOrder>, done: () => void) => {
          finish()
          end.current = finale(root.current!, order, () => {
            end.current = null
            done()
          })
        }),
      }
    },
    [root, contextSafe],
  )

  return null
}

/** Build the sequence of one settle. Returns what takes it to its end. */
function settle(board: HTMLElement, { from, to, before }: BoardPlay, done: () => void): () => void {
  const elements = lanesOf(board)
  const tokens = motionTokens()

  if (reducedMotion()) {
    // Nothing travels: the new order and numbers are there, and fade in.
    const fade = gsap.fromTo(elements, { opacity: 0 }, { opacity: 1, duration: FADE })
    const finish = () => {
      fade.progress(1).kill()
      gsap.set(elements, { clearProps: 'opacity' })
      delete board.dataset.motion
      done()
    }
    board.dataset.motion = 'settle'
    fade.eventCallback('onComplete', finish)
    return finish
  }

  const was = new Map(from.standings.map((row, place) => [row.id, { ...row, place }]))
  // The lanes stand in the order of the standings.
  const lanes: Lane[] = elements.map((element, place) => {
    const row = to.standings[place]
    const old = was.get(row.id)
    const name = part(element, '[data-name]')
    const box = measure(element)
    return {
      element,
      shape: part(element, '.lane-shape'),
      slab: part(element, '.lane-slab'),
      wipe: part(element, '.lane-wipe'),
      name,
      score: part(element, '.lane-score'),
      total: part(element, '[data-total]'),
      tag: part(element, '[data-change]'),
      row,
      leader: row.rank === 1,
      wasLeader: old ? old.rank === 1 : row.rank === 1,
      oldRank: old?.rank ?? null,
      climbs: !!old && (old.rank && row.rank ? row.rank < old.rank : place < old.place),
      slides: false,
      before: before.get(row.id),
      fitted: name.style.fontStretch,
      size: name.style.fontSize,
      box,
      at: shapeOf(box),
    }
  })

  // While they cross, the lanes keep the look they had. Measured in it, then in the new one.
  const turning = lanes.filter((lane) => lane.before && lane.leader !== lane.wasLeader)
  const final = lanes.map((lane) => lane.box)
  for (const lane of turning) {
    wear(lane.element, lane.wasLeader)
    lane.name.style.fontStretch = `${lane.before!.stretch}%`
    lane.name.style.fontSize = `${lane.before!.nameSize}px`
  }
  lanes.forEach((lane, place) => {
    lane.box = measure(lane.element)
    const { before: old, box } = lane
    // A lane that turns, or that joins or leaves a tie for the lead, also changes height or edge.
    lane.slides =
      !!old &&
      !turning.includes(lane) &&
      Math.abs(old.height - box.height) < 1 &&
      Math.abs(old.height - final[place].height) < 1 &&
      old.left === box.left
  })

  const { surge, cut, quick } = tokens
  const schedule = settleSchedule(lanes.length, turning.length > 0, tokens)
  const starts = crossingStarts(lanes.length)
  // The change stays long enough to be read, inside the settle.
  const tagsOut = Math.max(schedule.end, 1.2) - quick
  const moved = changes(from, to)
  const tags: HTMLElement[] = []
  const totals: { text: ChildNode; to: number; change: number }[] = []
  const timeline = gsap.timeline()
  const ghosts: HTMLElement[] = []

  lanes.forEach((lane, place) => {
    const { element, row, box } = lane
    if (!lane.before) {
      // A new lane drives in from the left.
      timeline.fromTo(
        element,
        { x: -(box.left + box.front) },
        { x: 0, duration: cut, ease: 'salip-cut' },
        0,
      )
      return
    }
    if (lane.slides) element.dataset.slides = ''
    // Room for the lane to be taller than its box while it travels.
    else {
      const room = Math.max(box.height, lane.before.height, final[place].height)
      lane.shape.style.setProperty('--room', `${room}px`)
    }
    lane.at = shapeOf(lane.before)
    draw(lane)
    timeline.to(
      lane.at,
      { ...shapeOf(box), duration: surge, ease: 'salip-surge', onUpdate: () => draw(lane) },
      starts[place],
    )
    // The rank on the slab changes when the lane arrives.
    const { oldRank } = lane
    if (oldRank && row.rank && oldRank !== row.rank) {
      const rank = part(element, '[data-rank]').firstChild!
      rank.nodeValue = String(oldRank)
      timeline.call(() => void (rank.nodeValue = String(row.rank)), [], starts[place] + surge)
    }
    // Whoever gains rank cuts over the lanes being passed, with an orange leading edge.
    if (lane.climbs) {
      element.style.zIndex = '2'
      element.dataset.climbing = ''
      timeline.call(() => void delete element.dataset.climbing, [], schedule.crossed)
    }

    const change = moved.get(row.id)
    if (change === undefined) return
    totals.push({ text: lane.total.firstChild!, to: row.total, change })
    lane.tag.textContent = `${change > 0 ? '+' : ''}${formatScore(change)}`
    tags.push(lane.tag)
  })

  // The totals run together, in steps of about two frames: each number written is a layout.
  const run = { done: 0 }
  let shown = -1
  const count = () => {
    const step = Math.round(run.done * COUNT_STEPS)
    if (step === shown) return
    shown = step
    for (const { text, to: total, change } of totals) {
      text.nodeValue = formatScore(Math.round(total - change * (1 - step / COUNT_STEPS)))
    }
  }
  count()
  timeline.to(run, { done: 1, duration: COUNT, ease: 'salip-cut', onUpdate: count }, 0)

  // Every change comes and goes at once: wiped in from the left, and out to the right.
  const flash = { shown: 0, gone: 0 }
  const wipeTags = () =>
    tags.forEach((tag) => {
      tag.style.clipPath = `inset(0 ${100 - flash.shown}% 0 ${flash.gone}%)`
    })
  wipeTags()
  timeline.to(flash, { shown: 100, duration: FLASH, ease: 'salip-quick', onUpdate: wipeTags }, 0)
  timeline.to(flash, { gone: 100, duration: quick, ease: 'salip-quick', onUpdate: wipeTags }, tagsOut)

  // A removed player's lane leaves to the right, and the others close up.
  const stays = new Set(to.standings.map((row) => row.id))
  const host = board.querySelector('[data-ghosts]')!
  for (const [id, { copy, top, left, height }] of before) {
    if (stays.has(id)) continue
    const inner = copy.querySelector('.lane-content') as HTMLElement
    for (const element of [copy, ...copy.querySelectorAll<HTMLElement>('*')]) {
      for (const name of ['lane', 'rank', 'name', 'total', 'change']) delete element.dataset[name]
    }
    copy.classList.add('lane-ghost')
    inner.style.transform = ''
    Object.assign(copy.style, {
      top: `${top}px`,
      left: `${left}px`,
      height: `${height}px`,
      width: `${board.clientWidth - 2 * left}px`,
    })
    host.append(copy)
    ghosts.push(copy)
    timeline.to(copy, { x: board.clientWidth, duration: cut, ease: 'salip-cut' }, 0)
  }

  if (turning.length > 0) takeOver(timeline, turning, final, to, schedule, tokens)

  const finish = () => {
    timeline.kill()
    for (const lane of lanes) {
      const { element, name, score, total, tag } = lane
      wear(element, lane.leader)
      delete element.dataset.climbing
      delete element.dataset.wiping
      delete element.dataset.slides
      lane.shape.style.transform = ''
      for (const written of [lane.shape, lane.slab, lane.wipe]) {
        VARIABLES.forEach((variable) => written.style.removeProperty(variable))
      }
      element.style.transform = element.style.zIndex = element.style.translate = ''
      score.style.transform = name.style.transform = name.style.clipPath = ''
      name.style.fontStretch = lane.fitted
      name.style.fontSize = lane.size
      total.firstChild!.nodeValue = formatScore(lane.row.total)
      if (lane.row.rank) part(element, '[data-rank]').firstChild!.nodeValue = String(lane.row.rank)
      tag.textContent = ''
      tag.style.clipPath = tag.style.transform = ''
    }
    ghosts.forEach((ghost) => ghost.remove())
    delete board.dataset.motion
    done()
  }
  board.dataset.motion = 'settle'
  // `end` is the planned length: a settle never lasts longer.
  timeline.call(finish, [], Math.max(schedule.end, tagsOut + quick))
  return finish
}

/**
 * After the crossing, a new leader's lane is cut open by a yellow wipe, breaks out to both edges of
 * the screen, and its letters widen; the old leader's drains back and its letters narrow.
 */
function takeOver(
  timeline: gsap.core.Timeline,
  turning: Lane[],
  final: Box[],
  to: Snapshot,
  { wipe, open }: { wipe: number; open: number },
  { cut }: { cut: number },
) {
  const phone = onPhone()
  // Every tween belongs to the timeline, so that stopping it stops all of them.
  const later = { immediateRender: false, ease: 'salip-cut' }
  for (const lane of turning) {
    const { element, name, leader } = lane
    const box = final[to.standings.indexOf(lane.row)]
    const crossing = lane.box
    // Where the crossing leaves the lane: its back edge, and past the whole of its front.
    const { left, front, height } = crossing
    const clear = left + front + height
    const past = Math.max(clear, box.left + box.front + box.height)
    // The front of the wipe, in the list's coordinates.
    const edge = { x: 0 }
    const place = () => {
      lane.wipe.style.setProperty('--wipe', `${edge.x - lane.box.left}px`)
      // Each part takes the ink of what it lies on: yellow behind the front, petrol ahead of it.
      // The front is slanted, so what counts is where it is halfway up the lane.
      const { back, foot, clear, height } = lane.at
      const front = edge.x - height / 2
      name.dataset.on = front > back + (foot - back) / 4 ? 'leader' : 'plain'
      lane.score.dataset.on = front > foot - clear - lane.box.scoreWidth / 2 ? 'leader' : 'plain'
    }

    timeline.call(
      () => {
        edge.x = leader ? left : clear
        place()
        element.dataset.wiping = ''
        // What drains from an old leader lies over its new colour.
        if (!leader) element.dataset.fill = 'plain'
      },
      [],
      wipe,
    )
    timeline.fromTo(
      edge,
      { x: leader ? left : clear },
      { x: leader ? past : left, duration: cut, onUpdate: place, ...later },
      wipe,
    )
    timeline.call(
      () => {
        if (leader) element.dataset.fill = 'leader'
        delete element.dataset.wiping
      },
      [],
      wipe + cut,
    )

    // The layout takes the new look; the lane still stands where it stood, and opens from there.
    timeline.call(
      () => {
        element.toggleAttribute('data-wide', leader)
        element.dataset.ink = leader ? 'leader' : 'plain'
        // The phone switches the width of the letters in one step, under the wipe.
        name.style.fontStretch = phone ? lane.fitted : `${crossing.stretch}%`
        name.style.fontSize = lane.size
        lane.box = box
        draw(lane)
        place()
      },
      [],
      open,
    )
    timeline.to(
      lane.at,
      {
        ...shapeOf(box),
        duration: OPEN,
        ease: 'salip-cut',
        onUpdate: () => {
          draw(lane)
          place()
        },
      },
      open,
    )
    if (!phone) {
      timeline.fromTo(
        name,
        { fontStretch: `${crossing.stretch}%` },
        { fontStretch: `${box.stretch}%`, duration: OPEN, ...later },
        open,
      )
    }
  }
}
