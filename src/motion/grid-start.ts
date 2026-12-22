// Grid start needs no library, so that the first view of the Scoreboard has it even before GSAP has
// arrived, and never shows the lanes first and takes them away again.
import { ENTER_STEP, FADE } from './timing'
import { reducedMotion, tokens } from './tokens'

/** The lanes shoot in from the left edge, one after another, and stop in place. */
export function gridStart(board: HTMLElement) {
  if (!board.animate || !window.matchMedia) return
  const { surge, curves } = tokens()
  const still = reducedMotion()
  const lanes = [...board.querySelectorAll<HTMLElement>('.lanes-list > [data-lane]')]
  const runs = lanes.map((lane, index) => {
    if (still) return lane.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE * 1000 })
    const front = lane.querySelector<HTMLElement>('.lane-content')!.offsetWidth
    return lane.animate(
      [{ transform: `translateX(${-(lane.offsetLeft + front)}px)` }, { transform: 'translateX(0)' }],
      {
        duration: surge * 1000,
        delay: index * ENTER_STEP * 1000,
        easing: curves.surge,
        fill: 'backwards',
      },
    )
  })
  board.dataset.motion = 'enter'
  void Promise.allSettled(runs.map((run) => run.finished)).then(() => {
    if (board.dataset.motion === 'enter') delete board.dataset.motion
  })
}
