'use client'

import { Maximize, Menu } from 'lucide-react'
import { useRef } from 'react'
import { setWinRule } from '@/match/match'
import type { WinRule } from '@/match/model'
import type { MatchStore } from '@/store/store'
import { useStoreState } from '@/store/use-store'
import { Button } from '@/ui/button'
import { WIN_RULE_NAMES } from '@/ui/win-rules'
import { isStandalone } from './standalone'
import { ThemeChoice } from './theme-choice'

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

/**
 * Safari deletes what a page stored after 7 days of use without a visit; an application on the home
 * screen is exempt (docs/research/browser-limits.md). Apple's browsers are the ones that do it.
 */
function SafariNote() {
  if (!navigator.vendor.startsWith('Apple') || isStandalone()) return null
  return (
    <p id="export-note" className="mt-2 text-sm text-muted">
      Safari may delete the match after 7 days of use without a visit. An export keeps it.
    </p>
  )
}

export function MatchMenu({
  store,
  onNewMatch,
  onExport,
  onImport,
  onFullscreen,
}: {
  store: MatchStore | null
  /** Asks, and then starts the next match. */
  onNewMatch: () => void
  onExport: () => void
  /** Opens the file chooser. */
  onImport: () => void
  onFullscreen: (byKeyboard: boolean) => void
}) {
  const menu = useRef<HTMLDivElement>(null)

  // Closed first, so that the focus is back on the menu's button when what follows is done.
  const then = (act: () => void) => () => {
    menu.current!.togglePopover?.(false)
    act()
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
            <div className="mt-3 flex flex-col gap-3 border-t border-line pt-3">
              <Button onClick={then(onNewMatch)}>New match</Button>
              <div>
                <Button onClick={then(onExport)} className="w-full">
                  Export CSV
                </Button>
                <SafariNote />
              </div>
              <Button onClick={then(onImport)}>Import CSV</Button>
            </div>
          </>
        )}
        <div className="mt-3 border-t border-line pt-3">
          <ThemeChoice />
        </div>
        {/* The top bar has no room for it on a phone. */}
        <div className="mt-3 border-t border-line pt-3 md:hidden">
          <Button
            onClick={(event) => then(() => onFullscreen(event.detail === 0))()}
            className="flex w-full items-center justify-center gap-2"
          >
            <Maximize aria-hidden size={20} />
            Fullscreen
          </Button>
        </div>
      </div>
    </>
  )
}
