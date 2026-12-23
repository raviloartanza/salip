import type { CSSProperties } from 'react'
import type { Snapshot } from '@/match/model'
import { formatScore } from '@/match/standings'

/** Where a name of several words may break: at the space nearest its middle. */
function halves(name: string): [string, string] | null {
  const spaces = [...name.matchAll(/ /g)].map((space) => space.index)
  const off = (index: number) => Math.abs(index - name.length / 2)
  const [middle] = spaces.sort((a, b) => off(a) - off(b))
  return middle === undefined ? null : [name.slice(0, middle), name.slice(middle + 1)]
}

/**
 * The last picture of an ended match: the champion's name as large as the screen allows, with the
 * total beside it, joint champions in equal bands, and the final standings along the bottom.
 */
export function FinalPicture({ snapshot: { standings } }: { snapshot: Snapshot }) {
  const champions = standings.filter((row) => row.rank === 1)
  return (
    <>
      <ul
        aria-label={champions.length > 1 ? 'Champions' : 'Champion'}
        className="champions"
        data-champions
      >
        {champions.map((row) => {
          const total = formatScore(row.total)
          const parts = halves(row.name)
          return (
            <li
              key={row.id}
              className="champion"
              data-line={row.id}
              style={{ '--figures': total.length } as CSSProperties}
            >
              <span data-rank className="sr-only">
                {row.rank}
                <span>Champion</span>
              </span>
              <span className="champion-name">
                <span data-name>
                  {parts ? (
                    <>
                      <span>{parts[0]}</span> <span>{parts[1]}</span>
                    </>
                  ) : (
                    row.name
                  )}
                </span>
              </span>
              <span data-total className="champion-total">
                {total}
              </span>
            </li>
          )
        })}
      </ul>
      <ol
        aria-label="Final standings"
        className="final"
        style={{ '--rows': Math.ceil(standings.length / 2), '--count': standings.length } as CSSProperties}
      >
        {standings.map((row) => (
          <li key={row.id} data-line={row.id} data-lead={row.rank === 1 || undefined}>
            <span data-rank>{row.rank}</span>
            <span data-name>{row.name}</span>
            <span data-total>{formatScore(row.total)}</span>
          </li>
        ))}
      </ol>
    </>
  )
}
