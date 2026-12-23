'use client'

import { Download, Upload } from 'lucide-react'
import { countScoresAfter, setRoundCount, setWinRule } from '@/match/match'
import { LIMITS, type WinRule } from '@/match/model'
import type { MatchStore } from '@/store/store'
import { useStoreState } from '@/store/use-store'
import { Button } from '@/ui/button'
import { Choice } from '@/ui/choice'
import type { Said } from '@/ui/message'
import { WIN_RULE_NAMES } from '@/ui/win-rules'
import { RoundStepper } from './round-stepper'
import { countedScores } from './words'

/** Everything about the match as a whole: its rules, the next one, and its file. */
export function MatchCard({
  store,
  say,
  onReopen,
  onNewMatch,
  onExport,
  onImport,
  exportNote,
}: {
  store: MatchStore
  say: (said: Said) => void
  onReopen: () => void
  onNewMatch: (samePlayers: boolean, byKeyboard: boolean) => void
  onExport: () => void
  /** Opens the file chooser. */
  onImport: () => void
  /** What this browser has to say beside the export. */
  exportNote?: string
}) {
  const { match } = useStoreState(store)
  const ended = match.status === 'ended'

  const changeRounds = (wanted: number) => {
    const count = Math.min(LIMITS.rounds, Math.max(1, wanted))
    const { roundCount } = match
    const lost = countScoresAfter(match, count)
    store.change((now) => setRoundCount(now, count))
    if (!lost) return
    const rounds =
      roundCount - count === 1 ? `Round ${roundCount}` : `Rounds ${count + 1} to ${roundCount}`
    say({
      text: `${rounds} and ${countedScores(lost)} removed.`,
      action: { label: 'Undo', run: () => store.undo() },
    })
  }

  return (
    <>
      <Choice
        legend="Win rule"
        options={Object.entries(WIN_RULE_NAMES) as [WinRule, string][]}
        value={match.winRule}
        onChoose={(rule) => store.change((now) => setWinRule(now, rule))}
        disabled={ended}
      />
      <RoundStepper count={match.roundCount} onCount={changeRounds} disabled={ended} />
      {ended && (
        <div className="card-row">
          <p>The match has ended, and is locked.</p>
          <Button onClick={onReopen}>Reopen</Button>
        </div>
      )}
      <div role="group" aria-labelledby="new-match" className="card-group">
        <p id="new-match" className="card-title">
          New match
        </p>
        <div className="card-row">
          <Button onClick={(event) => onNewMatch(true, event.detail === 0)}>Same players</Button>
          <Button onClick={(event) => onNewMatch(false, event.detail === 0)}>Empty</Button>
        </div>
      </div>
      <div className="card-group">
        <div className="card-row">
          <Button
            lesser
            icon={<Download aria-hidden size={20} />}
            data-nudge="down"
            onClick={onExport}
            aria-describedby={exportNote ? 'export-note' : undefined}
          >
            Export CSV
          </Button>
          <Button
            lesser
            icon={<Upload aria-hidden size={20} />}
            data-nudge="up"
            onClick={onImport}
          >
            Import CSV
          </Button>
        </div>
        {exportNote && (
          <p id="export-note" className="card-note">
            {exportNote}
          </p>
        )}
      </div>
    </>
  )
}
