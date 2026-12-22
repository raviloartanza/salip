// A match as a CSV file, and such a file as a match (docs/ARCHITECTURE.md, Data Flow: CSV;
// docs/SECURITY.md, Input Validation). A file is taken whole or not at all.
import { cleanName, matchTitle, parseScore, shownName } from '@/match/match'
import { LIMITS, type Match, type MatchStatus, type Player, type WinRule } from '@/match/model'
import { takeSnapshot } from '@/match/standings'

export const MAX_CSV_BYTES = 256 * 1024

export type CsvSeparator = ',' | ';'
/** `row` is the number a spreadsheet gives it; null for what is wrong with the file as a whole. */
export type CsvError = { row: number | null; message: string }
export type CsvResult = { ok: true; match: Match } | { ok: false; errors: CsvError[] }

const FORMAT = 'Salip match'
const VERSION = '1'
/** The words of the file, which stay as they are whatever the interface says. */
const WIN_RULES: Record<WinRule, string> = { highest: 'Highest wins', lowest: 'Lowest wins' }
const STATUSES: Record<MatchStatus, string> = { live: 'Live', ended: 'Ended' }

/**
 * A name that begins with one of these can run as a formula in a spreadsheet, so it is written with
 * a ' before it. A name that already begins with ' and such a sign gets one more, so that taking one
 * off on the way back gives every name as it was.
 */
const FORMULA = /^'*[=+\-@\t\r\n＝＋－＠]/

const protect = (name: string): string => (FORMULA.test(name) ? `'${name}` : name)
const unprotect = (name: string): string =>
  name.startsWith("'") && FORMULA.test(name.slice(1)) ? name.slice(1) : name

export function toCsv(match: Match, separator: CsvSeparator): string {
  const players = new Map(match.players.map((player, index) => [player.id, { player, index }]))
  const rows = takeSnapshot(match, null).standings.map(({ id, rank, total }) => {
    const { player, index } = players.get(id)!
    const name = player.name.trim() ? player.name : shownName(player, index)
    return [rank ?? '', protect(name), ...player.scores.map((score) => score ?? ''), total]
  })
  const rounds = Array.from({ length: match.roundCount }, (_, index) => `Round ${index + 1}`)
  const lines = [
    [FORMAT, VERSION],
    ['Match name', protect(match.name)],
    ['Win rule', WIN_RULES[match.winRule]],
    ['Status', STATUSES[match.status]],
    [],
    ['Rank', 'Player', ...rounds, 'Total'],
    ...rows,
  ]
  const field = (value: string) =>
    [separator, '"', '\r', '\n'].some((special) => value.includes(special))
      ? `"${value.replaceAll('"', '""')}"`
      : value
  // The byte order mark is how a spreadsheet knows that the names are UTF-8.
  const written = lines.map((line) => `${line.map((value) => field(String(value))).join(separator)}\r\n`)
  return `\uFEFF${written.join('')}`
}

/** A spreadsheet may save in UTF-16, or in the encoding of Windows. */
function decode(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes)
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

/** The rows as a spreadsheet has them: a quoted line break does not start a new one. */
function parseRows(text: string, separator: string): { rows: string[][]; unclosed: number | null } {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let at = 0; at < text.length; at++) {
    const character = text[at]
    if (quoted) {
      if (character !== '"') field += character
      else if (text[at + 1] === '"') field += text[++at]
      else quoted = false
    } else if (character === '"' && field === '') quoted = true
    else if (character === separator) {
      row.push(field)
      field = ''
    } else if (character === '\n' || character === '\r') {
      if (character === '\r' && text[at + 1] === '\n') at++
      rows.push([...row, field])
      row = []
      field = ''
    } else field += character
  }
  if (quoted) return { rows, unclosed: rows.length + 1 }
  if (field !== '' || row.length > 0) rows.push([...row, field])
  return { rows, unclosed: null }
}

const isEmpty = (row: string[]): boolean => row.every((value) => value.trim() === '')

/** Without the empty fields that a spreadsheet adds to make every row as long as the longest. */
function used(row: string[]): string[] {
  let length = row.length
  while (length > 0 && row[length - 1].trim() === '') length--
  return row.slice(0, length).map((value) => value.trim())
}

/** A value from the file as a message names it. */
function named(value: string): string {
  const characters = Array.from(value)
  return `"${characters.length > 20 ? `${characters.slice(0, 20).join('')}…` : value}"`
}

const HEADINGS = 'Expected the headings Rank, Player, Round 1 and so on, and Total.'

/** How many rounds the headings name, or what is wrong with them. */
function roundsOf(headings: string[]): number | string {
  const rounds = headings.slice(2, -1)
  const right =
    headings[0] === 'Rank' &&
    headings[1] === 'Player' &&
    headings.at(-1) === 'Total' &&
    rounds.length > 0 &&
    rounds.every((heading, index) => heading === `Round ${index + 1}`)
  if (!right) return HEADINGS
  return rounds.length > LIMITS.rounds ? `A match holds up to ${LIMITS.rounds} rounds.` : rounds.length
}

const failed = (row: number | null, message: string): CsvResult => ({
  ok: false,
  errors: [{ row, message }],
})

const FOREIGN = 'This is not a CSV file that Salip exported.'

export function readCsv(bytes: Uint8Array, newId: () => string): CsvResult {
  if (bytes.length > MAX_CSV_BYTES) return failed(null, 'The file is larger than 256 KB.')
  const text = decode(bytes)
  if (text.trim() === '') return failed(null, 'The file is empty.')
  // The first line says which separator the rest takes.
  const separator = /^"?Salip match"?([,;\t])/.exec(text)?.[1]
  if (!separator) return failed(1, FOREIGN)
  const { rows, unclosed } = parseRows(text, separator)
  if (unclosed) return failed(unclosed, 'A quote is opened and never closed.')

  const errors: CsvError[] = []
  const wrong = (index: number, message: string) => errors.push({ row: index + 1, message })

  const [format, version] = used(rows[0])
  if (format !== FORMAT) return failed(1, FOREIGN)
  if (version !== VERSION) {
    return failed(1, `This file is of version ${named(version ?? '')}, which Salip cannot read.`)
  }

  /** The value beside `label`, in the row that has to hold both. */
  const value = (index: number, label: string, expected: string): string | null => {
    const row = rows[index] ?? []
    if (row[0]?.trim() !== label) {
      wrong(index, expected)
      return null
    }
    if (!isEmpty(row.slice(2))) wrong(index, 'There is more in this row than Salip wrote.')
    return row[1] ?? ''
  }
  const title = value(1, 'Match name', 'Expected "Match name" and the name.')
  const name = cleanName(unprotect(title ?? ''))
  if (name.length > LIMITS.matchName) {
    wrong(1, `The name of the match holds up to ${LIMITS.matchName} characters.`)
  }
  const oneOf = <Key extends string>(
    index: number,
    label: string,
    words: Record<Key, string>,
  ): Key | undefined => {
    const expected = `Expected "${label}" and ${Object.values(words)
      .map((word) => `"${word}"`)
      .join(' or ')}.`
    const found = value(index, label, expected)?.trim()
    const key = (Object.keys(words) as Key[]).find((word) => words[word] === found)
    if (found !== undefined && !key) wrong(index, expected)
    return key
  }
  const winRule = oneOf(2, 'Win rule', WIN_RULES)
  const status = oneOf(3, 'Status', STATUSES)

  let head = 4
  while (head < rows.length && isEmpty(rows[head])) head++
  const roundCount = roundsOf(used(rows[head] ?? []))
  if (typeof roundCount === 'string') {
    wrong(Math.min(head, rows.length), roundCount)
    return { ok: false, errors }
  }

  const players: Player[] = []
  for (let index = head + 1; index < rows.length; index++) {
    const row = rows[index]
    if (isEmpty(row)) continue
    if (players.length === LIMITS.players) {
      wrong(index, `A match holds up to ${LIMITS.players} players.`)
      break
    }
    let playerName = cleanName(unprotect(row[1] ?? ''))
    if (playerName.length > LIMITS.playerName) {
      wrong(index, `A name holds up to ${LIMITS.playerName} characters.`)
    }
    // Written in place of no name at all.
    if (playerName === shownName({ name: '' }, players.length)) playerName = ''
    const scores = Array.from({ length: roundCount }, (_, round) => {
      const written = (row[2 + round] ?? '').trim()
      if (written === '') return null
      const parsed = parseScore(written)
      // A lone minus sign is a score half typed, which no file holds.
      if (parsed.ok && parsed.score !== null) return parsed.score
      wrong(index, `${named(written)} is not a score.`)
      return null
    })
    // Past the scores stands the total, which is computed again, and then nothing.
    if (!isEmpty(row.slice(3 + roundCount))) {
      wrong(index, 'There is more in this row than there are columns.')
    }
    players.push({ id: newId(), name: playerName, scores })
  }
  if (players.length === 0) wrong(rows.length, 'The file holds no player.')
  const scored = players.some((player) => player.scores.some((score) => score !== null))
  if (errors.length === 0 && status === 'ended' && !scored) {
    wrong(3, 'A match without a score cannot be ended.')
  }

  if (errors.length > 0) return { ok: false, errors }
  return {
    ok: true,
    match: { version: 1, name, winRule: winRule!, status: status!, roundCount, players },
  }
}

/** What is said of a file that was not taken (DESIGN.md, Voice and Tone). */
export function describeErrors([first, ...others]: CsvError[]): string {
  const where = first.row === null ? '' : `Row ${first.row}: `
  const count = others.length
  const more = count ? ` ${count} more ${count === 1 ? 'error' : 'errors'}.` : ''
  return `${where}${first.message}${more} Nothing was changed.`
}

/** The match and the day of the device, without what a file name cannot hold. */
export function csvFileName(match: Match, day: Date): string {
  const safe = matchTitle(match.name)
    .replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[. ]+|[. ]+$/g, '')
  const two = (value: number) => String(value).padStart(2, '0')
  const date = `${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())}`
  return `${safe || matchTitle('')} ${date}.csv`
}

/** A spreadsheet in a locale that writes decimals with a comma expects a semicolon. */
export const separatorFor = (decimal: string): CsvSeparator => (decimal.includes(',') ? ';' : ',')
