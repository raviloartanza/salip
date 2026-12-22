// The speed stripes. The browser runs them off the main thread for as long as they are on screen.
import { PHONE, STILL } from './tokens'

/** One stripe width in this long. */
const DRIFT = 4000

/**
 * Faint stripes drift forward inside the leader's lane while the match is live. They stand still on
 * a phone, under reduced motion, and while the page is hidden. Returns what stops them.
 */
export function drift(board: HTMLElement): (() => void) | undefined {
  if (!board.animate || !window.matchMedia) return
  const stilled = [STILL, PHONE].map((query) => window.matchMedia(query))
  let runs: Animation[] = []
  const hide = () => runs.forEach((run) => (document.hidden ? run.pause() : run.play()))
  const start = () => {
    runs.forEach((run) => run.cancel())
    runs = stilled.some((query) => query.matches)
      ? []
      : [...board.querySelectorAll<HTMLElement>('.lane-stripes')].map((stripes) =>
          stripes.animate(
            [{ transform: 'translateX(0)' }, { transform: 'translateX(var(--stripe))' }],
            { duration: DRIFT, iterations: Infinity },
          ),
        )
    hide()
  }
  start()
  stilled.forEach((query) => query.addEventListener('change', start))
  document.addEventListener('visibilitychange', hide)
  return () => {
    runs.forEach((run) => run.cancel())
    stilled.forEach((query) => query.removeEventListener('change', start))
    document.removeEventListener('visibilitychange', hide)
  }
}
