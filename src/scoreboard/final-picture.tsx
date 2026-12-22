import type { CSSProperties, ReactNode } from 'react'
import type { Snapshot } from '@/match/model'
import { formatScore } from '@/match/standings'

/** How many columns a phone, a tablet, and a laptop give `count` things, and the rows that makes. */
function grid(count: number, phone: number, tablet: number, laptop: number) {
  return Object.fromEntries(
    Object.entries({ phone, tablet, laptop }).flatMap(([size, columns]) => [
      [`--columns-${size}`, columns],
      [`--rows-${size}`, Math.ceil(count / columns)],
    ]),
  ) as CSSProperties
}

const laptopColumns = (count: number) => (count > 9 ? 4 : count > 4 ? 3 : count)

/**
 * The last picture of an ended match: the champion's yellow over the whole Scoreboard, joint
 * champions in equal bands, and the final standings along the bottom. It needs no motion, so a view
 * that opens on an ended match has it at once; the finale plays the way to it (src/motion/finale.ts).
 */
export function FinalPicture({
  snapshot: { standings },
  head,
  offer,
  leaving = false,
}: {
  snapshot: Snapshot
  /** A copy of the Scoreboard's header, in the ink that yellow takes. */
  head: ReactNode
  /** What the operator may do next. It stands under the standings. */
  offer?: ReactNode
  /** It is on its way out, because the match was reopened. */
  leaving?: boolean
}) {
  const champions = standings.filter((row) => row.rank === 1)
  const count = standings.length
  const bands = champions.length
  return (
    <div
      data-final
      className="final"
      data-champions={bands}
      // Everyone is a champion: the bands are the standings, and the list is for a screen reader.
      data-everyone={bands === count || undefined}
      inert={leaving}
    >
      {/* The header below says the same to a screen reader. */}
      <div aria-hidden>{head}</div>
      <ul
        aria-label={bands > 1 ? 'Champions' : 'Champion'}
        className="final-champions"
        style={grid(bands, bands > 4 ? 2 : 1, bands > 4 ? 2 : 1, bands > 8 ? 4 : bands > 3 ? 2 : 1)}
      >
        {champions.map((row) => (
          <li key={row.id} data-champion={row.id} className="final-band">
            <div className="final-band-in">
              <p className="final-label label">
                <span aria-hidden className="leader-mark" />
                <span>Champion</span>
              </p>
              <p data-champion-name className="final-name">
                <span>{row.name}</span>
              </p>
              <p data-champion-total className="final-total">
                {formatScore(row.total)}
              </p>
            </div>
          </li>
        ))}
      </ul>
      <div className="final-foot">
        <ol
          aria-label="Final standings"
          className="final-standings"
          style={grid(count, count > 8 ? 2 : 1, Math.min(count, 2), laptopColumns(count))}
        >
          {standings.map((row) => (
            <li key={row.id} data-final-row className="final-row">
              <span data-rank className={`final-rank ${row.rank === 1 ? 'leader-slab' : ''}`}>
                {row.rank}
                {row.rank === 1 && <span aria-hidden className="leader-mark" />}
              </span>
              <span data-name className="final-row-name">
                {row.name}
              </span>
              <span data-total className="final-row-total">
                {formatScore(row.total)}
              </span>
            </li>
          ))}
        </ol>
        {offer && <div className="final-offer">{offer}</div>}
      </div>
    </div>
  )
}
