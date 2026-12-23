'use client'

import { Download, Upload } from 'lucide-react'
import { useState } from 'react'
import { countScoresAfter, hasScore, setRoundCount, setWinRule } from '@/match/match'
import { LIMITS, type WinRule } from '@/match/model'
import type { MatchStore } from '@/store/store'
import { useStoreState } from '@/store/use-store'
import { Button, TurnButton } from '@/ui/button'
import { Choice } from '@/ui/choice'
import { ConfirmDialog, type Question } from '@/ui/confirm-dialog'
import { Panel } from '@/ui/panel'
import { WIN_RULE_NAMES } from '@/ui/win-rules'
import { RoundStepper } from './round-stepper'
import { countedScores } from './table-panel'

/** Everything about the match as a whole: its rules, its end, the next one, and its file. */
export function MatchPanel({
  store,
  shown,
  tabbed,
  onEnd,
  onReopen,
  onNewMatch,
  onExport,
  onImport,
  exportNote,
}: {
  store: MatchStore
  shown: boolean
  tabbed: boolean
  /** Each of these two asks, and then does it. */
  onEnd: () => void
  onNewMatch: () => void
  onReopen: () => void
  onExport: () => void
  /** Opens the file chooser. */
  onImport: () => void
  /** What this browser has to say beside the export. */
  exportNote?: string
}) {
  const { match } = useStoreState(store)
  const ended = match.status === 'ended'
  const [question, setQuestion] = useState<Question | null>(null)

  const changeRounds = (wanted: number) => {
    const count = Math.min(LIMITS.rounds, Math.max(1, wanted))
    const change = () => store.change((now) => setRoundCount(now, count))
    const lost = countScoresAfter(match, count)
    if (lost === 0) return change()
    const gone = match.roundCount - count
    setQuestion({
      sentence:
        gone === 1
          ? `Remove round ${match.roundCount} and ${countedScores(lost)}?`
          : `Remove rounds ${count + 1} to ${match.roundCount} and ${countedScores(lost)}?`,
      action: gone === 1 ? `Remove round ${match.roundCount}` : `Remove ${gone} rounds`,
      act: change,
    })
  }

  return (
    <Panel name="match" title="Match" shown={shown} tabbed={tabbed} className="panel-side on-ink">
      <div className="panel-body edge">
        <Choice
          legend="Win rule"
          options={Object.entries(WIN_RULE_NAMES) as [WinRule, string][]}
          value={match.winRule}
          onChoose={(rule) => store.change((now) => setWinRule(now, rule))}
          disabled={ended}
        />
        {ended && <p className="text-sm">Locked: the match has ended.</p>}
        <RoundStepper count={match.roundCount} onCount={changeRounds} disabled={ended} />
        <div className="flex flex-col gap-2">
          {/* The end, and in its place the way back once the match has ended. */}
          <TurnButton
            main={!ended}
            disabled={!ended && !hasScore(match)}
            onClick={ended ? onReopen : onEnd}
          >
            {ended ? 'Reopen' : 'End match'}
          </TurnButton>
          <TurnButton main={ended} onClick={onNewMatch}>
            New match
          </TurnButton>
        </div>
        <div>
          <div className="flex flex-wrap gap-2">
            <Button
              icon={<Download aria-hidden size={20} />}
              data-nudge="down"
              onClick={onExport}
              aria-describedby={exportNote ? 'export-note' : undefined}
              className="grow"
            >
              Export CSV
            </Button>
            <Button
              icon={<Upload aria-hidden size={20} />}
              data-nudge="up"
              onClick={onImport}
              className="grow"
            >
              Import CSV
            </Button>
          </div>
          {exportNote && (
            <p id="export-note" className="mt-2 text-sm">
              {exportNote}
            </p>
          )}
        </div>
      </div>
      {question && <ConfirmDialog question={question} onClose={() => setQuestion(null)} />}
    </Panel>
  )
}
