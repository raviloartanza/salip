// The motion tokens of DESIGN.md, as the stylesheet defines them, and what about the visitor changes
// an effect.
import { secondsOf } from './timing'

export function tokens() {
  const styles = getComputedStyle(document.documentElement)
  const duration = (name: string) =>
    secondsOf(styles.getPropertyValue(`--transition-duration-${name}`))
  const curve = (name: string) => styles.getPropertyValue(`--ease-${name}`).trim()
  return {
    step: duration('step'),
    curves: { step: curve('step') },
  }
}

/** Asked at every effect, so that a preference changed while the page is open counts at once. */
export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
