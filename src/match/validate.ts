// The checks of a stored match and of a snapshot (docs/SECURITY.md, Input Validation). The server
// and the viewer use the same ones. A value is taken whole or not at all.
import { cleanName, isScore } from './match'
import {
  LIMITS,
  MAX_TOTAL,
  type Match,
  type Player,
  type Snapshot,
  type Standing,
} from './model'

type Fields = Record<string, unknown>

/** An object with exactly these fields. */
function fieldsOf(value: unknown, keys: string[]): Fields | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const found = Object.keys(value)
  return found.length === keys.length && keys.every((key) => found.includes(key))
    ? (value as Fields)
    : null
}

function nameOf(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null
  const name = cleanName(value)
  return name.length <= max ? name : null
}

const isId = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= LIMITS.id

const isWhole = (value: unknown, min: number, max: number): value is number =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max

const isWinRule = (value: unknown): value is Match['winRule'] =>
  value === 'highest' || value === 'lowest'

const isStatus = (value: unknown): value is Match['status'] =>
  value === 'live' || value === 'ended'

/** A list of 1 to 16 items with unique identifiers, each of which passes `parse`. */
function listOf<Item extends { id: string }>(
  value: unknown,
  parse: (item: unknown) => Item | null,
): Item[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > LIMITS.players) return null
  const items: Item[] = []
  for (const entry of value) {
    const item = parse(entry)
    if (!item) return null
    items.push(item)
  }
  return new Set(items.map((item) => item.id)).size === items.length ? items : null
}

export function parseMatch(value: unknown): Match | null {
  const match = fieldsOf(value, [
    'version',
    'name',
    'winRule',
    'status',
    'roundCount',
    'players',
  ])
  if (!match || match.version !== 1) return null
  const { winRule, status, roundCount } = match
  const name = nameOf(match.name, LIMITS.matchName)
  if (name === null || !isWinRule(winRule) || !isStatus(status)) return null
  if (!isWhole(roundCount, 1, LIMITS.rounds)) return null

  const players = listOf<Player>(match.players, (entry) => {
    const player = fieldsOf(entry, ['id', 'name', 'scores'])
    if (!player || !isId(player.id)) return null
    const playerName = nameOf(player.name, LIMITS.playerName)
    const { scores } = player
    if (playerName === null || !Array.isArray(scores) || scores.length !== roundCount) return null
    if (!scores.every((score) => score === null || isScore(score))) return null
    return { id: player.id, name: playerName, scores }
  })
  return players && { version: 1, name, winRule, status, roundCount, players }
}

export function parseSnapshot(value: unknown): Snapshot | null {
  const snapshot = fieldsOf(value, ['version', 'name', 'winRule', 'status', 'round', 'standings'])
  if (!snapshot || snapshot.version !== 1) return null
  const { winRule, status } = snapshot
  const name = nameOf(snapshot.name, LIMITS.matchName)
  if (name === null || !isWinRule(winRule) || !isStatus(status)) return null

  const round = fieldsOf(snapshot.round, ['last', 'count'])
  if (!round) return null
  const { last, count } = round
  if (!isWhole(last, 0, LIMITS.rounds) || !isWhole(count, 0, LIMITS.rounds)) return null

  const standings = listOf<Standing>(snapshot.standings, (entry) => {
    const row = fieldsOf(entry, ['id', 'name', 'total', 'rank', 'change'])
    if (!row || !isId(row.id)) return null
    const playerName = nameOf(row.name, LIMITS.playerName)
    const { total, rank, change } = row
    if (playerName === null) return null
    if (!isWhole(total, -MAX_TOTAL, MAX_TOTAL) || !isWhole(change, -MAX_TOTAL, MAX_TOTAL)) {
      return null
    }
    if (rank !== null && !isWhole(rank, 1, LIMITS.players)) return null
    return { id: row.id, name: playerName, total, rank, change }
  })
  return (
    standings && { version: 1, name, winRule, status, round: { last, count }, standings }
  )
}
