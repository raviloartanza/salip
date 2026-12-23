import type { CSSProperties } from 'react'
import type { Snapshot } from '@/match/model'
import { formatScore } from '@/match/standings'
import { Columns } from './column'

/**
 * The last picture of an ended match: the champion's column over the whole Scoreboard, joint
 * champions side by side, and the final standings along the bottom.
 */
export function FinalPicture({ snapshot: { standings } }: { snapshot: Snapshot }) {
  const champions = standings.filter((row) => row.rank === 1)
  return (
    <>
      <Columns
        standings={champions}
        label={champions.length > 1 ? 'Champions' : 'Champion'}
        ended
      />
      <ol
        aria-label="Final standings"
        className="final"
        style={{ '--rows': Math.ceil(standings.length / 2), '--count': standings.length } as CSSProperties}
      >
        {standings.map((row) => (
          <li key={row.id} data-lead={row.rank === 1 || undefined}>
            <span data-rank>{row.rank}</span>
            <span data-name>{row.name}</span>
            <span data-total>{formatScore(row.total)}</span>
          </li>
        ))}
      </ol>
    </>
  )
}
