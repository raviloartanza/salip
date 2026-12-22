'use client'

import { hasScore, reopenMatch } from '@/match/match'
import type { MatchStore } from '@/store/store'
import { useStoreState } from '@/store/use-store'
import { afterPaint } from './after-paint'

/**
 * End match, and in its place Reopen once the match has ended. It stays one button, so that the
 * focus stays on it.
 */
export function EndControl({
  store,
  onEnd,
  className = '',
}: {
  store: MatchStore
  /** Asks, and then ends the match. */
  onEnd: () => void
  className?: string
}) {
  const { match } = useStoreState(store)
  const ended = match.status === 'ended'
  return (
    <button
      type="button"
      disabled={!ended && !hasScore(match)}
      onClick={ended ? () => afterPaint(() => store.change(reopenMatch)) : onEnd}
      className={`end-control caps ${ended ? 'plain-button lifts' : 'main-button'} ${className}`}
    >
      {ended ? 'Reopen' : 'End match'}
    </button>
  )
}
