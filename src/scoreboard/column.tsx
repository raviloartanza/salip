import type { CSSProperties } from 'react'
import type { Standing } from '@/match/model'
import { formatScore } from '@/match/standings'
import { RollingName, RollingTotal } from '@/motion/rise'
import { wideShare } from './fit'

/** A row of standing columns, rank 1 at the far left. */
export function Columns({
  standings,
  wide,
  label,
  ended = false,
  rising = false,
  picture = false,
}: {
  standings: Standing[]
  /** The players whose columns are wider than the rest. */
  wide?: Set<string>
  label: string
  /** The leaders are the champions. */
  ended?: boolean
  /** The first view is playing. */
  rising?: boolean
  /** The standings as they were, drawn for a settle to start from. */
  picture?: boolean
}) {
  const share = wide?.size ? wideShare(wide.size, standings.length - wide.size) : 1
  const tracks = standings.map((row) => `minmax(2rem, ${wide?.has(row.id) ? share : 1}fr)`)
  const List = ended ? 'ul' : 'ol'
  return (
    <List
      aria-label={label}
      data-columns={picture ? undefined : true}
      data-picture={picture ? '' : undefined}
      data-rise={rising || undefined}
      className="columns"
      style={{ gridTemplateColumns: tracks.join(' ') }}
    >
      {standings.map((row, i) => (
        <Column
          key={row.id}
          row={row}
          wide={wide?.has(row.id) ?? false}
          ended={ended}
          rise={rising ? i : null}
        />
      ))}
    </List>
  )
}

/** One player: the rank, the name up the column, and the total. */
function Column({
  row,
  wide,
  ended,
  rise,
}: {
  row: Standing
  wide: boolean
  ended: boolean
  /** Its place in the first view's queue, while that plays. */
  rise: number | null
}) {
  const lead = row.rank === 1
  return (
    <li
      className="column"
      style={rise === null ? undefined : ({ '--i': rise } as CSSProperties)}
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
      {rise !== null && (
        <>
          <RollingName name={row.name} />
          <RollingTotal total={formatScore(row.total)} />
        </>
      )}
    </li>
  )
}
