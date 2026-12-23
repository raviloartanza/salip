// Totals, ranks, and standings come from here only.
import { hasScore, shownName } from './match'
import type { Match, Snapshot, Standing } from './model'

const sum = (scores: (number | null)[]): number =>
  scores.reduce<number>((total, score) => total + (score ?? 0), 0)

export function takeSnapshot(match: Match): Snapshot {
  const scored = hasScore(match)
  const rows = match.players.map((player, index) => ({
    id: player.id,
    name: shownName(player, index),
    total: sum(player.scores),
  }))
  // The sort is stable, so equal totals keep the order in which the players were added.
  const direction = match.winRule === 'highest' ? -1 : 1
  if (scored) rows.sort((a, b) => direction * (a.total - b.total))

  const standings: Standing[] = []
  rows.forEach((row, place) => {
    const above = standings[place - 1]
    const rank = !scored ? null : above?.total === row.total ? above.rank : place + 1
    standings.push({ ...row, rank })
  })

  return { version: 1, status: match.status, standings }
}

/** Whether two snapshots show the same. */
export function sameSnapshot(a: Snapshot, b: Snapshot): boolean {
  const shown = ({ status, standings }: Snapshot) =>
    JSON.stringify([status, standings.map(({ id, name, total, rank }) => [id, name, total, rank])])
  return shown(a) === shown(b)
}

/** A number as it is shown, with a true minus sign. */
export const formatScore = (score: number): string => String(score).replace('-', '−')

function listNames(names: string[]): string {
  if (names.length < 3) return names.join(' and ')
  return `${names.slice(0, -1).join(', ')}, and ${names.at(-1)}`
}

/** Whoever stands at rank 1 and what they do, and then everyone after. */
function describe(standings: Standing[], one: string, several: string): string {
  const first = standings.filter((row) => row.rank === 1)
  if (first.length === 0) return ''
  const names = listNames(first.map((row) => row.name))
  const lead = `${names} ${first.length > 1 ? several : one} with ${formatScore(first[0].total)}`
  const others = standings
    .filter((row) => row.rank !== 1)
    .map((row) => ` ${row.name} ${formatScore(row.total)}.`)
  return `${lead}.${others.join('')}`
}

/** The one sentence that announces a settle (DESIGN.md, Accessibility). */
export const describeStandings = ({ standings }: Snapshot): string =>
  describe(standings, 'leads', 'lead')

/** The one that announces the end of the match. */
export function describeFinal({ standings }: Snapshot): string {
  const said = describe(standings, 'wins', 'win')
  return said && `Final. ${said}`
}
