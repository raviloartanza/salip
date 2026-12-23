import type { Standing } from '@/match/model'
import { formatScore } from '@/match/standings'
import { wideShare } from './fit'

/** A row of standing columns, rank 1 at the far left. */
export function Columns({
  standings,
  wide,
  label,
  ended = false,
}: {
  standings: Standing[]
  /** The players whose columns are wider than the rest. */
  wide?: Set<string>
  label: string
  /** The leaders are the champions. */
  ended?: boolean
}) {
  const share = wide?.size ? wideShare(wide.size, standings.length - wide.size) : 1
  const tracks = standings.map((row) => `minmax(2rem, ${wide?.has(row.id) ? share : 1}fr)`)
  const List = ended ? 'ul' : 'ol'
  return (
    <List
      aria-label={label}
      data-columns
      className="columns"
      style={{ gridTemplateColumns: tracks.join(' ') }}
    >
      {standings.map((row) => (
        <Column key={row.id} row={row} wide={wide?.has(row.id) ?? false} ended={ended} />
      ))}
    </List>
  )
}

/** One player: the rank, the name up the column, and the total. */
function Column({ row, wide, ended }: { row: Standing; wide: boolean; ended: boolean }) {
  const lead = row.rank === 1
  return (
    <li
      className="column"
      data-column={row.id}
      data-lead={lead || undefined}
      data-wide={wide || undefined}
    >
      <span data-rank className="column-rank">
        {row.rank === null ? <span className="sr-only">No rank</span> : row.rank}
        {lead && <span className="sr-only">{ended ? 'Champion' : 'Leader'}</span>}
      </span>
      <span className="column-name">
        <span data-name>{row.name}</span>
      </span>
      <span data-total className="column-total">
        {formatScore(row.total)}
      </span>
    </li>
  )
}
