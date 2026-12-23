import { X } from 'lucide-react'
import type { ComponentProps } from 'react'
import type { Player, Standing } from '@/match/model'
import { formatScore } from '@/match/standings'
import { Flap } from '@/motion/flap'
import { IconButton } from '@/ui/button'
import { NameField } from '@/ui/name-field'
import { ScoreCell } from './score-cell'

export type CellHandlers = Pick<
  ComponentProps<'input'>,
  'onFocus' | 'onBlur' | 'onChange' | 'onClick' | 'onKeyDown' | 'onPointerDown'
>

export type ScoreView = {
  /** What the score field shows. */
  text: string
  /** It stands in the round being filled. */
  filled: boolean
  /** It reached the best score of its round. */
  best: boolean
}

/** The player's rank and name, one score per round, and the total with what is under it. */
export function PlayerRow({
  player,
  number,
  standing: { name, rank, total },
  distance,
  ended,
  scores,
  cursorRound,
  typing,
  tabRound,
  refused,
  inputMode,
  locked,
  handlers,
  onRename,
  onNamed,
  onRemove,
}: {
  player: Player
  /** The player's place in the order of adding, from 1. */
  number: number
  standing: Standing
  /** How far behind the leader, or null before the first score. */
  distance: number | null
  ended: boolean
  scores: ScoreView[]
  /** The round being written in this row. */
  cursorRound: number | null
  /** Something has been typed into it that is not confirmed yet. */
  typing: boolean
  tabRound: number | null
  refused: boolean
  inputMode: 'none' | 'numeric'
  /** The match has ended: the name and the scores are read, not written. */
  locked: boolean
  handlers: CellHandlers
  onRename: (name: string) => void
  /** The name has been typed to its end. */
  onNamed: () => void
  /** Absent for the last player of a match, who cannot be removed. */
  onRemove?: (byKeyboard: boolean) => void
}) {
  const leader = rank === 1
  const shownTotal = formatScore(total)
  return (
    <tr data-player={player.id} data-lead={leader || undefined}>
      <td data-part="rank" data-rank className="rank">
        {rank === null ? (
          <>
            <span aria-hidden>–</span>
            <span className="sr-only">No rank</span>
          </>
        ) : (
          <Flap value={String(rank)} />
        )}
      </td>
      <th scope="row" data-part="name">
        {/* A longer name is set narrower before any of it is cut. */}
        <div
          className="name"
          data-long={player.name.length > 12 || undefined}
          data-mid={(player.name.length > 8 && player.name.length <= 12) || undefined}
        >
          <NameField
            data-name
            aria-label={`Name of player ${number}`}
            placeholder={`Player ${number}`}
            maxLength={24}
            value={player.name}
            onRename={onRename}
            onBlur={onNamed}
            readOnly={locked}
          />
          {onRemove && (
            <IconButton
              label={`Remove ${name}`}
              // The row closes to the left.
              nudge="left"
              // On touch the name keeps the focus, so the button does not vanish under the finger.
              onMouseDown={(event) => event.preventDefault()}
              onClick={(event) => onRemove(event.detail === 0)}
              className="remove"
            >
              <X aria-hidden size={20} />
            </IconButton>
          )}
        </div>
      </th>
      {scores.map(({ text, filled, best }, index) => {
        const round = index + 1
        const cursor = round === cursorRound
        const invalid = cursor && refused
        return (
          <ScoreCell
            key={round}
            {...handlers}
            data-player={player.id}
            data-round={round}
            aria-label={`${name}, round ${round}`}
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? 'refused' : best ? 'best-score' : undefined}
            inputMode={inputMode}
            readOnly={locked}
            tabIndex={round === tabRound ? 0 : -1}
            data-typing={(cursor && typing) || undefined}
            value={text}
            filled={filled}
            best={best}
            open={cursor && !locked}
          />
        )
      })}
      <td data-part="total" data-col="total" className="total">
        <div data-total className="total-figure" data-long={shownTotal.length > 5 || undefined}>
          <Flap value={shownTotal} set="end" />
        </div>
        <div data-distance className="distance">
          {distance !== null &&
            (leader ? (
              ended ? (
                'Champion'
              ) : (
                'Leader'
              )
            ) : (
              <>
                <Flap value={formatScore(distance)} set="end" /> behind
              </>
            ))}
        </div>
      </td>
    </tr>
  )
}
