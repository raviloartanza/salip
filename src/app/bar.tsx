'use client'

// The bar above the board (DESIGN.md, The Table): three parts, each with its present value and a
// card with all that belongs to it, and at its end Undo and the one main button.
import { Undo2 } from 'lucide-react'
import { type ReactNode, useCallback, useRef, useState } from 'react'
import { hasScore } from '@/match/match'
import type { Match } from '@/match/model'
import { Flap } from '@/motion/flap'
import type { ShareState } from '@/share/operator'
import type { MatchStore } from '@/store/store'
import { useStoreState } from '@/store/use-store'
import { MatchCard } from '@/table/match-card'
import { Button, IconButton, MainButton } from '@/ui/button'
import { Card } from '@/ui/card'
import type { Said } from '@/ui/message'
import { WIN_RULE_NAMES } from '@/ui/win-rules'
import { SettingsCard } from './settings-card'
import { ShareCard, type ShareProps } from './share-card'
import { useTheme } from './theme-choice'
import { leaveField } from './use-match-end'

type PartName = 'match' | 'share' | 'settings'

const SHARE_VALUES: Record<ShareState['status'], string> = {
  off: 'Off',
  starting: 'Off',
  refused: 'Off',
  live: 'Live',
  reconnecting: 'Reconnecting',
  stopping: 'Reconnecting',
}

const roundsOf = (count: number) => (count === 1 ? '1 round' : `${count} rounds`)

/** What the Match part shows, and its short form for a phone. */
function matchValues({ status, winRule, roundCount }: Match): [string, string] {
  if (status === 'ended') return ['Ended', 'Ended']
  const rule = WIN_RULE_NAMES[winRule]
  return [`${rule}, ${roundsOf(roundCount)}`, `${rule.split(' ')[0]}, ${roundCount}`]
}

/** One part: its name and value, and the card that it opens. */
function Part({
  name,
  value,
  short = value,
  open,
  onPress,
  onClose,
  children,
}: {
  name: string
  value: string
  short?: string
  open: boolean
  onPress: () => void
  onClose: () => void
  children: ReactNode
}) {
  const button = useRef<HTMLButtonElement>(null)
  return (
    <div className="part">
      <button
        ref={button}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={onPress}
      >
        <span className="part-name">{name}</span>{' '}
        <span className="part-value">
          <span className="part-long">
            <Flap value={value} whole />
          </span>
          <span aria-hidden className="part-short">
            <Flap value={short} whole />
          </span>
        </span>
      </button>
      <Card open={open} onClose={onClose} label={name} opener={button} className="part-card">
        {children}
      </Card>
    </div>
  )
}

export function Bar({
  store,
  say,
  share,
  afterRound,
  onAfterRound,
  onNewMatch,
  onEnd,
  onReopen,
  onExport,
  onImport,
  exportNote,
}: {
  store: MatchStore
  say: (said: Said) => void
  share: ShareProps
  afterRound: boolean
  onAfterRound: (on: boolean) => void
  onNewMatch: (samePlayers: boolean, byKeyboard: boolean) => void
  /** Ends the match: the question has been asked here. */
  onEnd: () => void
  onReopen: () => void
  onExport: () => void
  /** Opens the file chooser. */
  onImport: () => void
  exportNote?: string
}) {
  const { match, canUndo } = useStoreState(store)
  const theme = useTheme()
  const [open, setOpen] = useState<PartName | 'end' | null>(null)
  const close = useCallback(() => setOpen(null), [])
  const main = useRef<HTMLButtonElement>(null)
  const ended = match.status === 'ended'
  const [long, short] = matchValues(match)

  const press = (part: PartName) => () => {
    // A score left behind settles, also where a press gives a button no focus, as on an iPhone.
    leaveField()
    setOpen((now) => (now === part ? null : part))
  }
  const part = (name: PartName) => ({
    open: open === name,
    onPress: press(name),
    onClose: close,
  })
  /** What a card does that changes the whole match closes it. */
  const andClose =
    <Arguments extends unknown[]>(act: (...all: Arguments) => void) =>
    (...all: Arguments) => {
      setOpen(null)
      act(...all)
    }

  return (
    <>
      <div className="bar on-ink" data-panel>
        <Part name="Match" value={long} short={short} {...part('match')}>
          <MatchCard
            store={store}
            say={say}
            onReopen={andClose(onReopen)}
            onNewMatch={andClose(onNewMatch)}
            onExport={onExport}
            onImport={andClose(onImport)}
            exportNote={exportNote}
          />
        </Part>
        <Part name="Share" value={SHARE_VALUES[share.state.status]} {...part('share')}>
          <ShareCard {...share} />
        </Part>
        <Part name="Settings" value={theme === 'dark' ? 'Dark' : 'Light'} {...part('settings')}>
          <SettingsCard afterRound={afterRound} onAfterRound={onAfterRound} />
        </Part>
      </div>
      <div className="bar-actions on-ink" data-panel>
        <IconButton
          label="Undo"
          nudge="back"
          disabled={!canUndo}
          onClick={() => {
            leaveField()
            store.undo()
          }}
        >
          <Undo2 aria-hidden size={20} />
        </IconButton>
        {(ended || hasScore(match)) && (
          <MainButton
            ref={main}
            aria-haspopup={ended ? undefined : 'dialog'}
            aria-expanded={ended ? undefined : open === 'end'}
            onClick={(event) => {
              leaveField()
              store.settle()
              if (!ended) return setOpen((now) => (now === 'end' ? null : 'end'))
              setOpen(null)
              onNewMatch(true, event.detail === 0)
            }}
          >
            {ended ? 'Play again' : 'End match'}
          </MainButton>
        )}
        <Card
          open={open === 'end' && !ended}
          onClose={close}
          label="End match"
          opener={main}
          className="end-card"
        >
          <p className="card-title">End the match? Scores are locked, and you can reopen it.</p>
          <div className="card-row">
            <Button lesser autoFocus onClick={close}>
              Keep playing
            </Button>
            <Button onClick={andClose(onEnd)}>End match</Button>
          </div>
        </Card>
      </div>
    </>
  )
}
