import { reducedMotion } from './tokens'

/** Whether an effect has anyone to see it: not in a hidden tab, and not for who asked for none. */
export const canPlay = () => document.visibilityState === 'visible' && !reducedMotion()
