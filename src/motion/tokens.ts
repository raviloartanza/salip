// The motion tokens of DESIGN.md, as the stylesheet defines them, and the two things about the
// visitor that change an effect.
import { secondsOf } from './timing'

export function tokens() {
  const styles = getComputedStyle(document.documentElement)
  const duration = (name: string) =>
    secondsOf(styles.getPropertyValue(`--transition-duration-${name}`))
  const curve = (name: string) => styles.getPropertyValue(`--ease-${name}`).trim()
  return {
    quick: duration('quick'),
    cut: duration('cut'),
    surge: duration('surge'),
    curves: { quick: curve('quick'), cut: curve('cut'), surge: curve('surge') },
  }
}

export const STILL = '(prefers-reduced-motion: reduce)'
/** Below Tailwind's `md`. */
export const PHONE = '(max-width: 47.99rem)'

/** Asked at every effect, so that a preference changed while the page is open counts at once. */
export const reducedMotion = () => window.matchMedia(STILL).matches
export const onPhone = () => window.matchMedia(PHONE).matches
