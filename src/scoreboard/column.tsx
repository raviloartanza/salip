import type { CSSProperties } from 'react'
import type { Standing } from '@/match/model'
import { formatScore } from '@/match/standings'
import { RollingName, RollingTotal } from '@/motion/rise'
import { graphemes } from '@/motion/text'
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
          place={i}
          wide={wide?.has(row.id) ?? false}
          ended={ended}
          rising={rising}
        />
      ))}
    </List>
  )
}

/** One player: the rank, the name up the column, and the total. */
function Column({
  row,
  place,
  wide,
  ended,
  rising,
}: {
  row: Standing
  /** From the left, and so its turn in the first view. */
  place: number
  wide: boolean
  ended: boolean
  rising: boolean
}) {
  const lead = row.rank === 1
  const total = formatScore(row.total)
  // The stylesheet times the hand-over by how much there is to roll in.
  const rolls = rising && { '--letters': graphemes(row.name).length, '--figures': total.length }
  return (
    <li
      className="column"
      // `--i` stays after the first view: taken away, it would leave an empty style behind.
      style={{ '--i': place, ...rolls } as CSSProperties}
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
        {total}
      </span>
      {rising && (
        <>
          <RollingName name={row.name} />
          <RollingTotal total={total} />
        </>
      )}
    </li>
  )
}
