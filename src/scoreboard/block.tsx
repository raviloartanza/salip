import type { CSSProperties } from 'react'
import type { Standing } from '@/match/model'
import { formatScore } from '@/match/standings'
import { RollingName, RollingTotal } from '@/motion/rise'
import { graphemes } from '@/motion/text'

/** The blocks of the standings, rank 1 at the far left, all of one width. */
export function Blocks({
  standings,
  label,
  rising = false,
  picture = false,
}: {
  standings: Standing[]
  label: string
  /** The first view is playing. */
  rising?: boolean
  /** The standings as they were, drawn for a settle to start from. */
  picture?: boolean
}) {
  return (
    <ol
      aria-label={label}
      data-blocks={picture ? undefined : true}
      data-picture={picture ? '' : undefined}
      data-rise={rising || undefined}
      className="blocks"
    >
      {standings.map((row, i) => (
        <Block key={row.id} row={row} place={i} rising={rising} />
      ))}
    </ol>
  )
}

/** One place and its player: one line of type, turned, with rank, name, and total. */
function Block({
  row,
  place,
  rising,
}: {
  row: Standing
  /** From the left. It gives the block its ground, and its turn in the first view. */
  place: number
  rising: boolean
}) {
  const lead = row.rank === 1
  const total = formatScore(row.total)
  // The stylesheet times the hand-over by how much there is to run in.
  const rolls = rising && { '--letters': graphemes(row.name).length, '--figures': total.length }
  return (
    <li
      className="block"
      // `--i` stays after the first view: taken away, it would leave an empty style behind.
      style={{ '--i': place, ...rolls } as CSSProperties}
      data-block={row.id}
      data-lead={lead || undefined}
      // The leaders stand on the accent; the others black and white in turn, as their place says.
      data-ground={lead ? 'accent' : place % 2 ? 'ink' : 'field'}
    >
      <span className="line">
        {/* Without a rank it takes no room in the line. */}
        <span data-rank className={row.rank === null ? 'sr-only' : 'line-rank'}>
          {row.rank ?? 'No rank'}
          {lead && <span className="sr-only">Leader</span>}
        </span>
        <span className="line-name">
          <span data-name>{row.name}</span>
          {rising && <RollingName name={row.name} />}
        </span>
        <span className="line-total">
          <span data-total>{total}</span>
          {rising && <RollingTotal total={total} />}
        </span>
      </span>
    </li>
  )
}
