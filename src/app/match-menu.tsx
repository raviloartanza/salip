'use client'

import { Menu } from 'lucide-react'
import { setWinRule } from '@/match/match'
import type { WinRule } from '@/match/model'
import type { MatchStore } from '@/store/store'
import { useStoreState } from '@/store/use-store'

const WIN_RULES: [WinRule, string][] = [
  ['highest', 'Highest wins'],
  ['lowest', 'Lowest wins'],
]

function WinRuleChoice({ store }: { store: MatchStore }) {
  const { match } = useStoreState(store)
  return (
    <fieldset>
      <legend className="label mb-2 text-muted">Win rule</legend>
      {WIN_RULES.map(([rule, name]) => (
        <label key={rule} className="flex min-h-11 cursor-pointer items-center gap-3 px-1">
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
    </fieldset>
  )
}

export function MatchMenu({ store }: { store: MatchStore | null }) {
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
      <div id="menu" popover="auto" role="dialog" aria-label="Menu" className="menu">
        {store && <WinRuleChoice store={store} />}
      </div>
    </>
  )
}
