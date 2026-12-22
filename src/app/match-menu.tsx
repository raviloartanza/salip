'use client'

import { Menu } from 'lucide-react'
import { useRef } from 'react'
import { setWinRule } from '@/match/match'
import type { WinRule } from '@/match/model'
import type { MatchStore } from '@/store/store'
import { useStoreState } from '@/store/use-store'
import { Button } from '@/ui/button'
import { WIN_RULE_NAMES } from '@/ui/win-rules'

function WinRuleChoice({ store }: { store: MatchStore }) {
  const { match } = useStoreState(store)
  const locked = match.status === 'ended'
  return (
    <fieldset disabled={locked}>
      <legend className="label mb-2 text-muted">Win rule</legend>
      {(Object.entries(WIN_RULE_NAMES) as [WinRule, string][]).map(([rule, name]) => (
        <label
          key={rule}
          className={`flex min-h-11 items-center gap-3 px-1 ${locked ? 'text-muted' : 'cursor-pointer'}`}
        >
          <input
            type="radio"
            name="win-rule"
            checked={match.winRule === rule}
            onChange={() => store.change((now) => setWinRule(now, rule))}
            className="size-5 accent-action-text"
          />
          {name}
        </label>
      ))}
      {locked && <p className="text-sm text-muted">Locked: the match has ended.</p>}
    </fieldset>
  )
}

export function MatchMenu({
  store,
  onNewMatch,
}: {
  store: MatchStore | null
  /** Asks, and then starts the next match. */
  onNewMatch: () => void
}) {
  const menu = useRef<HTMLDivElement>(null)

  // Closed first, so that the focus is back on the menu's button when the question closes.
  const startNew = () => {
    menu.current!.togglePopover?.(false)
    onNewMatch()
  }

  return (
    <>
      <button
        type="button"
        popoverTarget="menu"
        aria-label="Menu"
        title="Menu"
        className="icon-button lifts"
      >
        <Menu aria-hidden size={20} />
      </button>
      <div ref={menu} id="menu" popover="auto" role="dialog" aria-label="Menu" className="menu">
        {store && (
          <>
            <WinRuleChoice store={store} />
            <div className="mt-3 border-t border-line pt-3">
              <Button onClick={startNew} className="w-full">
                New match
              </Button>
            </div>
          </>
        )}
      </div>
    </>
  )
}
