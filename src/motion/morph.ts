// The change of window on a stage over both windows (DESIGN.md, Effects): each player's line turns
// a quarter between standing and lying, its rank, name, and total keeping their order in it, while
// the board's cells open or shut beside it. All of it is the browser's own animation on transforms,
// opacity, and clips, over one length of time, which a script sets or lets run.
import { type ChangePlan, curveOf, lineOf, onLine, planChange, type Line } from './morph-plan'
import {
  type Board,
  type Ground,
  type Part,
  PARTS,
  type Side,
  type Standings,
  type Words,
} from './pictures'
import { bezierOf } from './timing'
import type { tokens as tokensOf } from './tokens'

type Tokens = ReturnType<typeof tokensOf>

export type Morph = ChangePlan & {
  /** At this time, standing still. */
  seek(time: number): void
  /** On towards its end, or back to its start. */
  play(forwards: boolean): void
  /** Where it stands now. */
  time(): number
  /** `done` is called when it has run to its end, or back to its start. */
  whenDone(done: () => void): void
  /** Takes all of it away again. */
  remove(): void
}

/** How far the letters of a line narrow as they fly, and when they are at their narrowest. */
const NARROWED = 0.74
const FASTEST = 0.3

const element = (className: string, parent: Element) => {
  const made = parent.appendChild(document.createElement('div'))
  made.className = className
  return made
}

const colourOf = (ground: Ground) => (ground === 'none' ? 'transparent' : `var(--color-${ground})`)

/** A copy of a part's text, as one of its two ends draws it. */
function copyOfWords(words: Words, holder: Element): HTMLElement {
  const made = holder.appendChild(document.createElement('span'))
  made.className = 'morph-words'
  made.textContent = words.text
  Object.assign(made.style, {
    fontSize: `${words.size}px`,
    fontWeight: words.weight,
    fontStretch: words.stretch,
    wordSpacing: words.spacing,
    color: words.color,
  })
  return made
}

type Drawn = { words: Words; span: HTMLElement }

/** A name is cut where its room ends; a row's starts at the left of its field. */
function measured({ words, span }: Drawn): Words {
  const natural = span.offsetWidth
  // A width is read in whole pixels: a name that fills its room is not one that is cut.
  const cut = words.room !== undefined && natural > words.room + 1
  const length = cut ? words.room! : natural
  if (cut) span.style.width = `${length}px`
  if (words.length !== null) return words
  return { ...words, length, center: { x: words.x! + length / 2, y: words.center.y } }
}

type Options = {
  stage: HTMLElement
  windows: HTMLElement
  standings: Standings
  board: Board
  /** Towards the Table, so that the lines lie down, or towards the Scoreboard. */
  lying: boolean
  tokens: Tokens
}

/**
 * Draws the stage of one change on `windows`: from the Scoreboard to the Table where `lying`, and
 * the other way round where not. Returns what measures it and returns what runs it, at its start.
 * The two are each about what a slow phone does in a frame, and a frame between them has the stage
 * laid out before it is measured.
 */
export function drawMorph({ stage, windows, standings, board, lying, tokens }: Options) {
  const travel = tokens.travel * 1000
  const step = tokens.step * 1000
  const quick = tokens.quick * 1000
  const ease = curveOf(bezierOf(tokens.curves.travel))
  const ids = [...standings.sides.keys()].filter((id) => board.sides.has(id))
  const plan = planChange(ids.length, { travel, ease })
  const { duration } = plan

  /** Every animation lasts as long as the whole change, so that one time holds them all. */
  const all: Animation[] = []
  const animate = (
    target: Element,
    keyframes: Keyframe[],
    at: number,
    length: number,
    easing = 'linear',
  ) => {
    const delay = Math.max(0, Math.min(at, duration - 1))
    const run = Math.max(1, Math.min(length, duration - delay))
    const animation = target.animate(keyframes, {
      delay,
      duration: run,
      endDelay: duration - delay - run,
      easing,
      fill: 'both',
    })
    // Nothing runs until it is told to.
    animation.pause()
    all.push(animation)
  }
  /** Between the two ends, in the direction of the change. */
  const turn = <T>(standing: T, row: T): [T, T] => (lying ? [standing, row] : [row, standing])

  const backdrop = standings.backdrop
  if (backdrop) {
    const sheet = element('morph-backdrop', stage)
    Object.assign(sheet.style, {
      left: `${backdrop.x}px`,
      top: `${backdrop.y}px`,
      width: `${backdrop.w}px`,
      height: `${backdrop.h}px`,
    })
    if (standings.onIt) sheet.append(standings.onIt)
    const [from, to] = turn('translateY(0)', 'translateY(100%)')
    animate(sheet, [{ transform: from }, { transform: to }], 0, travel, tokens.curves.travel)
  }

  const lines = element('morph-lines', stage)

  type Pending = { from?: Drawn; to?: Drawn; mover: HTMLElement }
  const pending: { parts: Pending[]; a: Line; b: Line; delay: number }[] = []

  ids.forEach((id, place) => {
    const stood = standings.sides.get(id)!
    const lay = board.sides.get(id)!
    const [source, target] = turn<Side>(stood, lay)
    const delay = plan.delays[place]
    const a = lineOf(source.box, source.standing)
    const b = lineOf(target.box, target.standing)
    // The ground is drawn at the size of the row and scaled to what it has to be.
    const length = lay.box.w
    const thickness = Math.max(1, lay.box.h || lay.box.w / 8)

    const line = element('morph-line', lines)
    // The leader lies above all who follow.
    line.style.zIndex = String(ids.length - place)
    const ground = element('morph-ground', line)
    Object.assign(ground.style, { width: `${length}px`, height: `${thickness}px` })
    const base = element('morph-fill', ground)
    base.style.background = colourOf(source.ground)
    const placed = ({ x, y, angle, length: l, thickness: t }: Line) =>
      `translate(${x}px,${y - thickness / 2}px) rotate(${angle}deg) scale(${l / length},${t / thickness})`
    animate(
      ground,
      [{ transform: placed(a) }, { transform: placed(b) }],
      delay,
      travel,
      tokens.curves.travel,
    )
    // The white ones take the board's black, and give it back, while they are at their fastest:
    // the new ground wipes in from the start of the line.
    const switched = delay + travel * FASTEST - quick / 2
    if (source.ground !== target.ground) {
      const fill = element('morph-fill', ground)
      fill.style.background = colourOf(target.ground)
      animate(
        fill,
        [{ clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)' }],
        switched,
        quick,
        tokens.curves.quick,
      )
      // Gone once it is covered, or it would show through along the edges of what covers it.
      animate(base, [{ opacity: 1 }, { opacity: 0 }], switched + quick, 1)
    }
    // An edge parts it from the lines of its own colour that it crosses.
    animate(
      element('morph-edge', ground),
      [{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }],
      delay,
      travel,
    )
    if (stood.divided) {
      const divider = element('morph-divider', ground)
      // Two pixels on the block, however the ground is scaled.
      divider.style.height = `${(2 * thickness) / stood.box.w}px`
      const [from, to] = turn(1, 0)
      animate(divider, [{ opacity: from }, { opacity: to }], switched + quick / 2, 1)
    }
    // The leader's row has soft ends, its block has none.
    if (lay.ground === 'accent') {
      const [from, to] = turn('0px', '0.5rem')
      animate(
        ground,
        [{ borderRadius: from }, { borderRadius: to }],
        delay + travel / 2,
        travel / 2,
      )
    }

    const parts: Pending[] = []
    for (const part of PARTS) {
      const [was, is] = [source.parts[part], target.parts[part]]
      if (!was && !is) continue
      const mover = element('morph-mover', line)
      mover.dataset.part = part satisfies Part
      parts.push({
        mover,
        from: was && { words: was, span: copyOfWords(was, mover) },
        to: is && { words: is, span: copyOfWords(is, mover) },
      })
    }
    pending.push({ parts, a, b, delay })
  })

  // What opens and shuts beside the lines.
  stage.append(board.rest)
  const open = 'perspective(40rem) rotateX(0deg)'
  const shut = 'perspective(40rem) rotateX(-90deg)'
  for (const { element: cell, row, column } of board.flips) {
    const delay = row === 'head' ? 0 : row === 'add' ? (plan.delays.at(-1) ?? 0) : plan.delays[row]
    // They open once their line is nearly down, and shut as it sets off.
    const at = lying ? delay + travel * 0.45 + column * 12 : delay + column * 8
    animate(
      cell,
      [{ transform: lying ? shut : open }, { transform: lying ? open : shut }],
      at,
      // Shut, they are soon out of the way of what rises past them.
      lying ? quick * 1.6 : quick * 0.7,
      tokens.curves.quick,
    )
  }

  // Each row of the board that reaches out of view is cut where the board cuts it.
  if (board.clip) {
    const { x, y, w, h } = board.clip
    const cut = `inset(${y}px ${windows.clientWidth - x - w}px ${windows.clientHeight - y - h}px ${x}px)`
    const [from, to] = turn('inset(0px 0px 0px 0px)', cut)
    animate(lines, [{ clipPath: from }, { clipPath: to }], 0, duration, tokens.curves.travel)
    board.rest.style.clipPath = cut
  }

  return (): Morph => {
    // All copies are drawn: the names to measure are read at once, and then everything is set.
    const unmeasured = pending.flatMap(({ parts }) =>
      parts.flatMap(({ from, to }) => [from, to].filter((drawn) => drawn?.words.room !== undefined)),
    ) as Drawn[]
    for (const drawn of unmeasured) drawn.words = measured(drawn)

    for (const { parts, a, b, delay } of pending) {
      for (const { mover, from, to } of parts) {
        // One that only one end has keeps its place on its line.
        const atA = from && onLine(a, from.words.center)
        const atB = to && onLine(b, to.words.center)
        const [start, end] = [atA ?? atB!, atB ?? atA!]
        const placed = (line: Line, held: { along: number; beside: number }) =>
          `translate(${line.x}px,${line.y}px) rotate(${line.angle}deg) translate(${held.along}px,${held.beside}px)`
        animate(
          mover,
          [{ transform: placed(a, start) }, { transform: placed(b, end) }],
          delay,
          travel,
          tokens.curves.travel,
        )
        /** The size of one end as the other draws it. */
        const as = (other: Words | undefined, own: Words) =>
          other
            ? `scale(${other.length! / (own.length || 1)},${other.size / own.size})`
            : 'scale(1,1)'
        for (const [drawn, other, coming] of [
          [from, to, false],
          [to, from, true],
        ] as const) {
          if (!drawn) continue
          const own = `scale(1,1) translate(-50%,-50%)`
          const theirs = `${as(other?.words, drawn.words)} translate(-50%,-50%)`
          animate(
            drawn.span,
            [{ transform: coming ? theirs : own }, { transform: coming ? own : theirs }],
            delay,
            travel,
            tokens.curves.travel,
          )
          // Letters narrow while they fly, and widen as they stop.
          animate(
            drawn.span,
            [{ scale: '1 1' }, { scale: `${NARROWED} 1`, offset: FASTEST }, { scale: '1 1' }],
            delay,
            travel,
            'linear',
          )
          // The one gives way to the other as the new ground passes under it.
          const passed = delay + travel * FASTEST - quick / 2
          animate(
            drawn.span,
            [{ opacity: coming ? 0 : 1 }, { opacity: coming ? 1 : 0 }],
            passed + quick * Math.min(1, Math.max(0, start.along / a.length)),
            1,
          )
        }
      }
    }

    // The board itself: its ground unrolls from the top, the bar drops in, and they leave again.
    const real = (selector: string) => windows.querySelector<HTMLElement>(selector)
    const view = windows.getBoundingClientRect()
    const ground = real('.board-block')
    if (ground) {
      const rolled = 'inset(0% 0% 100% 0% round 0.75rem)'
      const whole = 'inset(0% 0% 0% 0% round 0.75rem)'
      const [from, to] = turn(rolled, whole)
      animate(
        ground,
        [{ clipPath: from }, { clipPath: to }],
        lying ? travel * 0.15 : travel * 0.3,
        travel * 0.6,
        tokens.curves.step,
      )
    }
    for (const each of ['.station > .bar', '.station > .bar-actions']) {
      const bar = real(each)
      if (!bar) continue
      const box = bar.getBoundingClientRect()
      // A phone's actions stand under the board, and come from below.
      const under = box.top - view.top > view.height / 2
      const away = `translateY(${under ? view.bottom - box.top : view.top - box.bottom}px)`
      const [from, to] = turn(away, 'translateY(0px)')
      animate(
        bar,
        [{ transform: from }, { transform: to }],
        lying ? travel * 0.3 : 0,
        step,
        tokens.curves.step,
      )
    }
    const said = real('.board-status')
    if (said) {
      const [from, to] = turn(0, 1)
      animate(said, [{ opacity: from }, { opacity: to }], lying ? duration - quick : 0, quick)
    }

    const clock = stage.animate([{}, {}], { duration, fill: 'both' })
    clock.pause()
    all.push(clock)

    return {
      ...plan,
      seek(time) {
        for (const animation of all) {
          animation.pause()
          animation.currentTime = time
        }
      },
      play(forwards) {
        for (const animation of all) {
          animation.playbackRate = forwards ? 1 : -1
          animation.play()
        }
      },
      time: () => Number(clock.currentTime ?? 0),
      whenDone(done) {
        clock.onfinish = done
      },
      remove() {
        clock.onfinish = null
        for (const animation of all) animation.cancel()
        stage.remove()
      },
    }
  }
}
