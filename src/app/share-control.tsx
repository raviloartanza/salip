'use client'

import { Radio, Share2, WifiOff, X } from 'lucide-react'
import { useCallback, useState } from 'react'
import type { ShareState } from '@/share/operator'
import type { MatchStore } from '@/store/store'
import { IconButton } from '@/ui/button'
import { Message, type Said } from '@/ui/message'
import { SharePanel } from './share-panel'
import { useShare } from './use-share'

/** What the control says of the share while the panel is closed. */
const SAYS: Record<ShareState['status'], [icon: typeof Share2, word: string]> = {
  off: [Share2, 'Share'],
  starting: [Share2, 'Share'],
  refused: [Share2, 'Share'],
  live: [Radio, 'Live'],
  reconnecting: [WifiOff, 'Reconnecting'],
  stopping: [WifiOff, 'Stopping'],
}

/** What a screen reader hears when the state of the share changes, panel open or not. */
const ANNOUNCED: Partial<Record<ShareState['status'], string>> = {
  live: 'Sharing is live.',
  reconnecting: 'Sharing is reconnecting.',
  stopping: 'Sharing is stopping.',
}

/** The Share control of the top bar, its panel, and what is said after a copy. */
export function ShareControl({ store, preview }: { store: MatchStore; preview: boolean }) {
  const { state, start, stop } = useShare(store, preview)
  const [said, setSaid] = useState<Said | null>(null)
  const dismiss = useCallback(() => setSaid(null), [])
  const [spoken, setSpoken] = useState({ status: state.status, words: '' })
  if (spoken.status !== state.status) {
    // A share that had said something and is off now has stopped.
    const words = ANNOUNCED[state.status] ?? (ANNOUNCED[spoken.status] && 'Sharing stopped.')
    setSpoken({ status: state.status, words: words ?? '' })
  }
  const [Icon, word] = SAYS[state.status]
  const name = word === 'Share' ? word : `Share: ${word.toLowerCase()}`

  async function copy(link: string) {
    try {
      await navigator.clipboard.writeText(link)
      setSaid({ text: 'Link copied.' })
    } catch {
      setSaid({ text: 'The link could not be copied. Select it and copy it by hand.', failed: true })
    }
  }

  return (
    <>
      <button
        type="button"
        popoverTarget="share"
        aria-label={name}
        title={name}
        className="share-control caps"
        data-state={state.status}
      >
        <Icon aria-hidden size={20} />
        <span>{word}</span>
      </button>
      <p data-testid="share-announcement" role="status" className="sr-only">
        {spoken.words}
      </p>
      <div id="share" popover="auto" role="dialog" aria-label="Share" className="menu share-sheet">
        <div className="flex items-center justify-between gap-3">
          <h2 className="caps text-lg">Share</h2>
          <IconButton label="Close" popoverTarget="share" popoverTargetAction="hide">
            <X aria-hidden size={20} />
          </IconButton>
        </div>
        {!preview && (
          <SharePanel state={state} onStart={start} onStop={stop} onCopy={copy} />
        )}
        {/* Inside the panel, so that dismissing what it says does not close the panel. */}
        <Message message={said} onDismiss={dismiss} />
      </div>
    </>
  )
}
