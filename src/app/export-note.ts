import { isStandalone } from './standalone'

/**
 * Safari deletes what a page stored after 7 days of use without a visit; an application on the home
 * screen is exempt (docs/research/browser-limits.md). Apple's browsers are the ones that do it.
 */
export const exportNote = (): string | undefined =>
  navigator.vendor.startsWith('Apple') && !isStandalone()
    ? 'Safari may delete the match after 7 days of use without a visit. An export keeps it.'
    : undefined
