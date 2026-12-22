import { X } from 'lucide-react'
import type { ComponentProps } from 'react'
import type { Player, Standing } from '@/match/model'
import { formatScore } from '@/match/standings'
import { NameField } from '@/ui/name-field'
import { IconButton } from '@/ui/button'

export type CellHandlers = Pick<
  ComponentProps<'input'>,
  'onFocus' | 'onBlur' | 'onChange' | 'onKeyDown' | 'onPointerDown'
>

/** The player's rank and name, one score per round, and the total. */
export function PlayerRow({
  player,
  number,
  standing: { name, rank, total },
  texts,
  activeRound,
  cursorRound,
  tabRound,
  refused,
  inputMode,
  locked,
  addColumn,
  handlers,
  onRename,
  onRemove,
}: {
  player: Player
  /** The player's place in the order of adding, from 1. */
  number: number
  standing: Standing
  /** What each score field shows. */
  texts: string[]
  /** The round being written, whose column is marked. */
  activeRound: number | null
  /** The same, when it is being written in this row. */
  cursorRound: number | null
  tabRound: number | null
  refused: boolean
  inputMode: 'none' | 'numeric'
  /** The match has ended: the name and the scores are read, not written. */
  locked: boolean
  addColumn: boolean
  handlers: CellHandlers
  onRename: (name: string) => void
  /** Absent for the last player of a match, who cannot be removed. */
  onRemove?: () => void
}) {
  const leader = rank === 1
  return (
    <tr data-player={player.id} className="group/row">
      <td className="sticky left-0 z-10 bg-background">
        <div
          data-rank
          className={`grid-box flex w-(--rank) items-center justify-center gap-1 border-l font-extrabold tabular-nums ${leader ? 'leader-slab' : ''}`}
        >
          {rank === null ? (
            <>
              <span aria-hidden className="text-muted">
                –
              </span>
              <span className="sr-only">No rank</span>
            </>
          ) : (
            rank
          )}
          {leader && (
            <>
              <span aria-hidden className="leader-mark" />
              <span className="sr-only">Leader</span>
            </>
          )}
        </div>
      </td>
      <th scope="row" className="sticky left-(--rank) z-10 bg-background text-left font-[450]">
        <div className="group/name grid-box relative w-(--name)">
          <NameField
            data-name
            aria-label={`Name of player ${number}`}
            placeholder={`Player ${number}`}
            maxLength={24}
            value={player.name}
            onRename={onRename}
            readOnly={locked}
            className={`size-full min-w-0 truncate bg-transparent px-2 text-base placeholder:text-muted ${onRemove ? 'group-focus-within/name:pr-11 pointer-fine:group-hover/row:pr-11' : ''}`}
          />
          {onRemove && (
            <IconButton
              label={`Remove ${name}`}
              // On touch the name keeps the focus, so the button does not vanish under the finger.
              onMouseDown={(event) => event.preventDefault()}
              onClick={onRemove}
              className="invisible absolute top-1/2 right-0 -translate-y-1/2 text-muted group-focus-within/name:visible pointer-fine:group-hover/row:visible"
            >
              <X aria-hidden size={20} />
            </IconButton>
          )}
        </div>
      </th>
      {texts.map((text, index) => {
        const round = index + 1
        const cursor = round === cursorRound
        return (
          <td
            key={round}
            data-active={cursor || undefined}
            className={`score-cell ${round === activeRound ? 'bg-lane' : ''}`}
          >
            <input
              {...handlers}
              data-player={player.id}
              data-round={round}
              aria-label={`${name}, round ${round}`}
              aria-invalid={(cursor && refused) || undefined}
              aria-describedby={cursor && refused ? 'refused' : undefined}
              type="text"
              inputMode={inputMode}
              readOnly={locked}
              autoComplete="off"
              enterKeyHint="next"
              placeholder=" "
              tabIndex={round === tabRound ? 0 : -1}
              value={text}
              // The click that brought the focus would otherwise undo the selection.
              onMouseUp={(event) => event.preventDefault()}
              className={`grid-box score w-(--round) ${text.length > 4 ? 'font-stretch-[75%]' : 'font-stretch-[87%]'}`}
            />
          </td>
        )
      })}
      {addColumn && (
        <td>
          <div className="grid-box w-11" />
        </td>
      )}
      <td className="sticky right-0 z-10 bg-background">
        <div
          data-total
          className="grid-box flex min-w-(--total) items-center justify-end border-l px-2 text-lg font-extrabold tabular-nums"
        >
          {formatScore(total)}
        </div>
      </td>
    </tr>
  )
}
