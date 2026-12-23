// Every change to a match: a function from a match to a new one. A change that is refused, or that
// changes nothing, gives back the match it was given. An ended match takes no change.
import { LIMITS, type Match, type Player, type WinRule } from './model'

/** Control characters, and the characters that reverse the direction of text (docs/SECURITY.md). */
const UNWANTED = /[\p{Cc}\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu

export function cleanName(name: string): string {
  return name.replace(UNWANTED, '')
}

/** Cut to `max` as the `maxlength` of a field counts, without cutting a character in half. */
function fit(name: string, max: number): string {
  let fitted = ''
  for (const character of cleanName(name)) {
    if (fitted.length + character.length > max) break
    fitted += character
  }
  return fitted
}

/** `index` is the player's place in the order of adding. */
export const shownName = (player: { name: string }, index: number): string =>
  player.name.trim() || `Player ${index + 1}`

const emptyScores = (count: number): null[] => Array<null>(count).fill(null)

const newPlayer = (id: string, rounds: number, name = ''): Player => ({
  id,
  name: fit(name, LIMITS.playerName),
  scores: emptyScores(rounds),
})

export function createMatch(ids: [string, string]): Match {
  return {
    version: 1,
    winRule: 'highest',
    status: 'live',
    roundCount: LIMITS.startRounds,
    players: ids.map((id) => newPlayer(id, LIMITS.startRounds)),
  }
}

const ended = (match: Match): boolean => match.status === 'ended'

export function setWinRule(match: Match, winRule: WinRule): Match {
  return ended(match) || winRule === match.winRule ? match : { ...match, winRule }
}

export function addPlayer(match: Match, id: string, name = ''): Match {
  if (ended(match) || match.players.length >= LIMITS.players) return match
  return { ...match, players: [...match.players, newPlayer(id, match.roundCount, name)] }
}

function changePlayer(match: Match, id: string, change: (player: Player) => Player): Match {
  if (ended(match)) return match
  let changed = false
  const players = match.players.map((player) => {
    if (player.id !== id) return player
    const next = change(player)
    changed = next !== player
    return next
  })
  return changed ? { ...match, players } : match
}

export function renamePlayer(match: Match, id: string, name: string): Match {
  const fitted = fit(name, LIMITS.playerName)
  return changePlayer(match, id, (player) =>
    fitted === player.name ? player : { ...player, name: fitted },
  )
}

export function removePlayer(match: Match, id: string): Match {
  if (ended(match) || match.players.length <= 1) return match
  const players = match.players.filter((player) => player.id !== id)
  return players.length === match.players.length ? match : { ...match, players }
}

/** Rounds are added and removed at the end. */
export function setRoundCount(match: Match, count: number): Match {
  if (ended(match) || !Number.isInteger(count)) return match
  const roundCount = Math.min(LIMITS.rounds, Math.max(1, count))
  if (roundCount === match.roundCount) return match
  const players = match.players.map((player) => ({
    ...player,
    scores:
      roundCount < match.roundCount
        ? player.scores.slice(0, roundCount)
        : [...player.scores, ...emptyScores(roundCount - match.roundCount)],
  }))
  return { ...match, roundCount, players }
}

export const isScore = (value: unknown): value is number =>
  Number.isInteger(value) && Math.abs(value as number) <= LIMITS.score

/** `round` counts from 1. */
export function setScore(
  match: Match,
  playerId: string,
  round: number,
  score: number | null,
): Match {
  if (!Number.isInteger(round) || round < 1 || round > match.roundCount) return match
  if (score !== null && !isScore(score)) return match
  return changePlayer(match, playerId, (player) => {
    if (player.scores[round - 1] === score) return player
    const scores = [...player.scores]
    scores[round - 1] = score
    return { ...player, scores }
  })
}

export type ParsedScore = { ok: true; score: number | null } | { ok: false }

/** What was typed into a score. A lone minus sign is a score not finished yet. */
export function parseScore(text: string): ParsedScore {
  const typed = text.trim().replace('−', '-')
  if (typed === '' || typed === '-') return { ok: true, score: null }
  if (!/^-?\d+$/.test(typed)) return { ok: false }
  // `|| 0` turns -0 into 0.
  const score = Number(typed) || 0
  return isScore(score) ? { ok: true, score } : { ok: false }
}

/** Whether every player has a score in `round`, which counts from 1. */
export const isRoundComplete = (match: Match, round: number): boolean =>
  match.players.every((player) => player.scores[round - 1] !== null)

export const hasScoreAfter = (match: Match, round: number): boolean =>
  match.players.some((player) => player.scores.slice(round).some((score) => score !== null))

/** The last round that holds a score: 1 where there is none. */
export function lastScoredRound(match: Match): number {
  let round = match.roundCount
  while (round > 1 && !hasScoreAfter(match, round - 1)) round--
  return round
}

/**
 * The round whose turn it is: the newest one with a score while a player is missing in it, or else
 * the one after it. Null after the last round, and once the match has ended.
 */
export function roundToFill(match: Match): number | null {
  if (ended(match)) return null
  let newest = match.roundCount
  while (newest > 0 && match.players.every((player) => player.scores[newest - 1] === null)) newest--
  if (newest > 0 && !isRoundComplete(match, newest)) return newest
  return newest < match.roundCount ? newest + 1 : null
}

/** Whether a match can be ended: a score of 0 counts, an empty one does not. */
export const hasScore = (match: Match): boolean =>
  match.players.some((player) => player.scores.some((score) => score !== null))

export function endMatch(match: Match): Match {
  return ended(match) || !hasScore(match) ? match : { ...match, status: 'ended' }
}

export function reopenMatch(match: Match): Match {
  return ended(match) ? { ...match, status: 'live' } : match
}

/**
 * The match that follows, with the same win rule: with the players of this one, in the order
 * `order` names them, or with two new ones. New players get new identifiers, which is how a view
 * knows that another match has begun.
 */
export function newMatch(match: Match, newId: () => string, order: string[] | null): Match {
  const names = new Map(match.players.map((player) => [player.id, player.name]))
  const players = (order?.filter((id) => names.has(id)).map((id) => names.get(id)!) ?? ['', '']).map(
    (name) => ({ ...newPlayer(newId(), LIMITS.startRounds), name }),
  )
  return {
    version: 1,
    winRule: match.winRule,
    status: 'live',
    roundCount: LIMITS.startRounds,
    players,
  }
}

export const countPlayerScores = (player: Player): number =>
  player.scores.filter((score) => score !== null).length

/** The scores that a match of `roundCount` rounds would lose. */
export const countScoresAfter = (match: Match, roundCount: number): number =>
  match.players.reduce(
    (sum, player) => sum + player.scores.slice(roundCount).filter((s) => s !== null).length,
    0,
  )
