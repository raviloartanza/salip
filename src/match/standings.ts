// Totals, ranks, and standings come from here only.
import { matchTitle, shownName } from './match'
import { MAX_TOTAL, type Match, type Snapshot, type Standing } from './model'

const sum = (scores: (number | null)[]): number =>
  scores.reduce<number>((total, score) => total + (score ?? 0), 0)

const lastScoredRound = (match: Match): number =>
  Math.max(
    0,
    ...match.players.map((player) => player.scores.findLastIndex((score) => score !== null) + 1),
  )

export function takeSnapshot(match: Match, before: Snapshot | null): Snapshot {
  const last = lastScoredRound(match)
  const totals = new Map(before?.standings.map((row) => [row.id, row.total]))
  const rows = match.players.map((player, index) => ({
    id: player.id,
    name: shownName(player, index),
    total: sum(player.scores),
  }))
  // The sort is stable, so equal totals keep the order in which the players were added.
  const direction = match.winRule === 'highest' ? -1 : 1
  if (last > 0) rows.sort((a, b) => direction * (a.total - b.total))

  const standings: Standing[] = []
  rows.forEach((row, place) => {
    const above = standings[place - 1]
    const rank = last === 0 ? null : above?.total === row.total ? above.rank : place + 1
    const moved = row.total - (totals.get(row.id) ?? row.total)
    const change = Math.min(MAX_TOTAL, Math.max(-MAX_TOTAL, moved))
    standings.push({ ...row, rank, change })
  })

  return {
    version: 1,
    name: matchTitle(match.name),
    winRule: match.winRule,
    status: match.status,
    round: { last, count: match.roundCount },
    standings,
  }
}

/** Whether two snapshots show the same, however the totals got there. */
export function sameSnapshot(a: Snapshot, b: Snapshot): boolean {
  const shown = ({ standings, ...snapshot }: Snapshot) =>
    JSON.stringify([snapshot, standings.map(({ id, name, total, rank }) => [id, name, total, rank])])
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
export function describeStandings({ round, standings }: Snapshot): string {
  const said = describe(standings, 'leads', 'lead')
  return said && `Round ${round.last}. ${said}`
}

/** The one that announces the end of the match. */
export function describeFinal({ standings }: Snapshot): string {
  const said = describe(standings, 'wins', 'win')
  return said && `Final. ${said}`
}
