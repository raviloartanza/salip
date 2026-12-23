'use client'

import { ArrowRight } from 'lucide-react'
import { hasScore, reopenMatch } from '@/match/match'
import type { MatchStore } from '@/store/store'
import { useStoreState } from '@/store/use-store'
import { MainLabel } from '@/ui/button'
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
      className={`end-control ${ended ? 'plain-button' : 'main-button'} ${className}`}
    >
      {ended ? (
        'Reopen'
      ) : (
        <>
          <MainLabel>End match</MainLabel>
          {/* The header of a phone has no room for it beside a running share. */}
          <ArrowRight aria-hidden size={20} className="max-md:hidden" />
        </>
      )}
    </button>
  )
}
