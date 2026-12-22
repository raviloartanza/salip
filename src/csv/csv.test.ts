import { describe, expect, it } from 'vitest'
import { createMatch } from '@/match/match'
import type { Match } from '@/match/model'
import {
  type CsvSeparator,
  csvFileName,
  describeErrors,
  MAX_CSV_BYTES,
  readCsv,
  separatorFor,
  toCsv,
} from './csv'

/** A match of the named players, in the order of adding, with their scores from round 1 on. */
function matchOf(
  rows: [name: string, scores: (number | null)[]][],
  change: Partial<Match> = {},
  rounds = 2,
): Match {
  const match = createMatch(['a', 'b'])
  return {
    ...match,
    name: 'Friday final',
    roundCount: rounds,
    players: rows.map(([name, scores], index) => ({
      id: `id${index}`,
      name,
      scores: Array.from({ length: rounds }, (_, round) => scores[round] ?? null),
    })),
    ...change,
  }
}

const bytes = (text: string) => new TextEncoder().encode(text)

function read(file: string | Uint8Array) {
  let next = 0
  return readCsv(typeof file === 'string' ? bytes(file) : file, () => `new${next++}`)
}

/** What was read, without the identifiers, which are new on every import. */
function imported(file: string | Uint8Array) {
  const result = read(file)
  if (!result.ok) throw new Error(JSON.stringify(result.errors))
  return result.match
}

const errors = (file: string | Uint8Array) => {
  const result = read(file)
  return result.ok ? [] : result.errors
}

const withoutIds = (match: Match) => ({
  ...match,
  players: match.players.map(({ name, scores }) => ({ name, scores })),
})

/** The lines of a file that Salip wrote, without the byte order mark. */
const lines = (match: Match, separator: CsvSeparator = ',') =>
  toCsv(match, separator).slice(1).split('\r\n')

const FRIDAY = matchOf([
  ['Dina', [25, 20]],
  ['Raka', [10, 20]],
])

/** A whole file with these player rows under two rounds. */
const file = (
  players: string[],
  head: Partial<Record<'format' | 'name' | 'rule' | 'status' | 'columns', string>> = {},
) =>
  [
    head.format ?? 'Salip match,1',
    head.name ?? 'Match name,Friday final',
    head.rule ?? 'Win rule,Highest wins',
    head.status ?? 'Status,Live',
    '',
    head.columns ?? 'Rank,Player,Round 1,Round 2,Total',
    ...players,
  ].join('\n')

describe('the file that is written', () => {
  it('is the format of docs/ARCHITECTURE.md, in UTF-8 with a byte order mark', () => {
    expect(toCsv(FRIDAY, ',')).toBe(
      '\uFEFFSalip match,1\r\nMatch name,Friday final\r\nWin rule,Highest wins\r\nStatus,Live\r\n' +
        '\r\nRank,Player,Round 1,Round 2,Total\r\n1,Dina,25,20,45\r\n2,Raka,10,20,30\r\n',
    )
  })

  it('takes a semicolon between its fields', () => {
    expect(lines(FRIDAY, ';').slice(5, 7)).toEqual([
      'Rank;Player;Round 1;Round 2;Total',
      '1;Dina;25;20;45',
    ])
  })

  it('lists the players in the order of their ranks, under either win rule', () => {
    const match = matchOf(
      [
        ['Raka', [10, 20]],
        ['Dina', [25, 20]],
        ['Bimo', [20, 10]],
      ],
      { winRule: 'lowest', status: 'ended' },
    )

    expect(lines(match).slice(2)).toEqual([
      'Win rule,Lowest wins',
      'Status,Ended',
      '',
      'Rank,Player,Round 1,Round 2,Total',
      '1,Raka,10,20,30',
      '1,Bimo,20,10,30',
      '3,Dina,25,20,45',
      '',
    ])
  })

  it('leaves an empty score empty, and writes a negative one as a plain number', () => {
    const match = matchOf([
      ['Raka', [-5, null]],
      ['Dina', [null, 0]],
    ])

    expect(lines(match).slice(6, 8)).toEqual(['1,Dina,,0,0', '2,Raka,-5,,-5'])
  })

  it('has no rank before a score, and shows an unnamed player as it is shown', () => {
    const match = matchOf(
      [
        ['', []],
        ['Dina', []],
      ],
      { name: '' },
    )

    expect(lines(match)[1]).toBe('Match name,')
    expect(lines(match).slice(6, 8)).toEqual([',Player 1,,,0', ',Dina,,,0'])
  })

  it.each(['=', '+', '-', '@', '\t', '\n', '\r', '＝', '＋', '－', '＠'])(
    'keeps a spreadsheet from running a name that begins with %j',
    (sign) => {
      const name = `${sign}HYPERLINK(1)`
      const written = toCsv(matchOf([[name, [1]]], { name }), ',')

      for (const field of written.match(/(?<=Match name,|1,)"?'[^,]*/g)!) {
        expect(field.replace(/^"/, '').startsWith(`'${sign}`)).toBe(true)
      }
      expect(written.match(/'/g)).toHaveLength(2)
    },
  )

  it('quotes a field with a separator, a quote, or a line break, and doubles the quotes', () => {
    const match = matchOf(
      [
        ['Raka, the "fast" one', [2]],
        ['Di;na', [1]],
      ],
      { name: 'Friday; "final"' },
    )

    expect(lines(match, ',')[1]).toBe('Match name,"Friday; ""final"""')
    expect(lines(match, ',').slice(6, 8)).toEqual([
      '1,"Raka, the ""fast"" one",2,,2',
      '2,Di;na,1,,1',
    ])
    expect(lines(match, ';').slice(6, 8)).toEqual([
      '1;"Raka, the ""fast"" one";2;;2',
      '2;"Di;na";1;;1',
    ])
  })
})

/** Names that a file has to carry unharmed. */
const AWKWARD = [
  'Raka, the "fast" one',
  'Di;na',
  '=SUM(A1:A9)',
  '+62',
  '-minus-',
  '@home',
  '＝full width',
  "'=already quoted",
  "''-twice",
  "'apostrophe",
  'Wulan 日本語',
  'Ωmega Привет 🎯',
  '  padded  ',
  '007',
  '"',
  'Tab\u00a0space',
]

describe('a file that Salip wrote', () => {
  const match = matchOf(
    // 0 - index, so that the first player's score is 0 and not -0.
    AWKWARD.map((name, index) => [name, [0 - index, null]]),
    { name: '=Friday, "final"; 決勝', winRule: 'lowest' },
  )

  it.each([',', ';'] as const)('comes back as the same match, written with %j', (separator) => {
    const back = imported(toCsv(match, separator))

    // Under this rule the last player leads, so the file lists them from the end.
    expect(withoutIds(back)).toEqual(
      withoutIds({ ...match, players: [...match.players].reverse() }),
    )
    expect(back.players.map((player) => player.id)).toEqual(match.players.map((_, i) => `new${i}`))
  })

  it('comes back with its empty scores, its rounds, and its status', () => {
    const ended = matchOf(
      [
        ['Dina', [null, 7, null]],
        ['Raka', [-99_999, 99_999, null]],
      ],
      { status: 'ended' },
      3,
    )

    expect(withoutIds(imported(toCsv(ended, ',')))).toEqual(withoutIds(ended))
  })

  it('leaves unnamed players and an unnamed match unnamed', () => {
    const match = matchOf(
      [
        ['', []],
        ['', []],
      ],
      { name: '' },
    )

    expect(withoutIds(imported(toCsv(match, ',')))).toEqual(withoutIds(match))
  })

  it('keeps showing what it showed when the ranks moved an unnamed player', () => {
    const match = matchOf([
      ['', [1]],
      ['', [2]],
    ])

    expect(imported(toCsv(match, ',')).players.map((player) => player.name)).toEqual([
      'Player 2',
      'Player 1',
    ])
  })

  it('holds 16 players over 100 rounds well inside the size that is read', () => {
    const match = matchOf(
      Array.from({ length: 16 }, (_, index) => [
        `${index}`.repeat(12).slice(0, 24),
        Array.from({ length: 100 }, () => -99_999),
      ]),
      {},
      100,
    )
    const written = toCsv(match, ',')

    expect(bytes(written).length).toBeLessThan(MAX_CSV_BYTES / 4)
    expect(imported(written).players).toHaveLength(16)
  })
})

describe('a file that a spreadsheet saved again', () => {
  const expected = withoutIds(FRIDAY)

  it('may have every line filled with separators, the empty one too', () => {
    const saved = [
      'Salip match,1,,,',
      'Match name,Friday final,,,',
      'Win rule,Highest wins,,,',
      'Status,Live,,,',
      ',,,,',
      'Rank,Player,Round 1,Round 2,Total',
      '1,Dina,25,20,45',
      '2,Raka,10,20,30',
      ',,,,',
      '',
      '',
    ].join('\r\n')

    expect(withoutIds(imported(saved))).toEqual(expected)
  })

  it('may be separated by tabs, in UTF-16', () => {
    const saved = toCsv(FRIDAY, ',').slice(1).replaceAll(',', '\t')
    const utf16 = new Uint8Array(Buffer.from(`\uFEFF${saved}`, 'utf16le'))

    expect(withoutIds(imported(utf16))).toEqual(expected)
    expect(withoutIds(imported(saved))).toEqual(expected)
  })

  it('may have quotes round every field, line feeds alone, and more columns than it uses', () => {
    const saved = toCsv(FRIDAY, ';')
      .slice(1)
      .split('\r\n')
      .map((line) => (line ? `${line.split(';').map((field) => `"${field}"`).join(';')};""` : ''))
      .join('\n')

    expect(withoutIds(imported(saved))).toEqual(expected)
  })

  it('may be in the encoding of Windows rather than in UTF-8', () => {
    const saved = toCsv(matchOf([['Andr\u00e9', [1]]]), ',').slice(1)

    expect(imported(new Uint8Array(Buffer.from(saved, 'latin1'))).players[0].name).toBe('Andr\u00e9')
  })

  it('may have a row with its ranks and totals changed or gone, which are computed again', () => {
    const saved = file([',Dina,25,20', '9,Raka,10,20,a lot'])

    expect(withoutIds(imported(saved))).toEqual(expected)
  })

  it('takes a true minus sign, and spaces around a score', () => {
    expect(imported(file(['1,Dina,−5, 7 ,2'])).players[0].scores).toEqual([-5, 7])
  })
})

describe('a file that cannot be read', () => {
  const ROWS = ['1,Dina,25,20,45']

  it.each([
    ['is empty', '', null, 'The file is empty.'],
    ['is another CSV file', 'name,score\nRaka,2', 1, 'This is not a CSV file that Salip exported.'],
    ['is not text', new Uint8Array([80, 75, 3, 4, 0, 0, 255, 254]), 1, 'This is not a CSV file that Salip exported.'],
    ['is of another version', file(ROWS, { format: 'Salip match,2' }), 1, 'This file is of version "2", which Salip cannot read.'],
    ['has no match name', file(ROWS, { name: 'Friday final' }), 2, 'Expected "Match name" and the name.'],
    ['has a name too long for a match', file(ROWS, { name: `Match name,${'x'.repeat(61)}` }), 2, 'The name of the match holds up to 60 characters.'],
    ['says more on the line of the name', file(ROWS, { name: 'Match name,Friday,final' }), 2, 'There is more in this row than Salip wrote.'],
    ['has a win rule of its own', file(ROWS, { rule: 'Win rule,Most wins' }), 3, 'Expected "Win rule" and "Highest wins" or "Lowest wins".'],
    ['has a status of its own', file(ROWS, { status: 'Status,Paused' }), 4, 'Expected "Status" and "Live" or "Ended".'],
    ['has other headings', file(ROWS, { columns: 'Player,Round 1,Round 2,Total' }), 6, 'Expected the headings Rank, Player, Round 1 and so on, and Total.'],
    ['has a heading too few', file(ROWS, { columns: 'Rank,Player,Round 1,Round 3,Total' }), 6, 'Expected the headings Rank, Player, Round 1 and so on, and Total.'],
    ['has no rounds', file(ROWS, { columns: 'Rank,Player,Total' }), 6, 'Expected the headings Rank, Player, Round 1 and so on, and Total.'],
    ['ends before the headings', 'Salip match,1\nMatch name,\nWin rule,Highest wins\nStatus,Live\n', 5, 'Expected the headings Rank, Player, Round 1 and so on, and Total.'],
    ['has no players', file([]), 7, 'The file holds no player.'],
    ['has a name too long for a player', file([`1,${'x'.repeat(25)},1,2,3`]), 7, 'A name holds up to 24 characters.'],
    ['has a score that is no number', file(['1,Dina,abc,20,45']), 7, '"abc" is not a score.'],
    ['has a score that is only a sign', file(['1,Dina,-,20,45']), 7, '"-" is not a score.'],
    ['has a score that is not whole', file(['1,Dina,2.5,20,45']), 7, '"2.5" is not a score.'],
    ['has a score out of range', file(['1,Dina,100000,20,45']), 7, '"100000" is not a score.'],
    ['has a value past the columns', file(['1,Dina,25,20,45,7']), 7, 'There is more in this row than there are columns.'],
    ['has a quote that never closes', file(['1,"Dina,25,20,45', '2,Raka,1,2,3']), 7, 'A quote is opened and never closed.'],
    ['is ended without a score', file([',Dina,,,0'], { status: 'Status,Ended' }), 4, 'A match without a score cannot be ended.'],
  ] as const)('%s', (_, content, row, message) => {
    expect(errors(content)).toEqual([{ row, message }])
  })

  it('holds more than 16 players', () => {
    const players = Array.from({ length: 18 }, (_, index) => `1,P${index},1,2,3`)

    expect(errors(file(players))).toEqual([{ row: 23, message: 'A match holds up to 16 players.' }])
  })

  it('holds more than 100 rounds', () => {
    const rounds = Array.from({ length: 101 }, (_, index) => `Round ${index + 1}`)

    expect(errors(file(ROWS, { columns: `Rank,Player,${rounds},Total` }))).toEqual([
      { row: 6, message: 'A match holds up to 100 rounds.' },
    ])
  })

  it('is larger than 256 KB', () => {
    const large = `${file(ROWS)}\n${' '.repeat(MAX_CSV_BYTES)}`

    expect(errors(large)).toEqual([{ row: null, message: 'The file is larger than 256 KB.' }])
  })

  it('is reported with every error and its row, as a spreadsheet numbers it', () => {
    const content = file(['1,"Di\nna",x,20,45', '2,Raka,10,y,30'], {
      rule: 'Win rule,Most wins',
    })

    expect(errors(content).map(({ row }) => row)).toEqual([3, 7, 8])
  })

  it('cuts a long value short where it names it', () => {
    expect(errors(file([`1,Dina,${'9'.repeat(500)},2,3`]))[0].message).toBe(
      `"${'9'.repeat(20)}…" is not a score.`,
    )
  })
})

describe('what is said of a file that cannot be read', () => {
  it('names the first error with its row', () => {
    expect(describeErrors([{ row: 9, message: '"abc" is not a score.' }])).toBe(
      'Row 9: "abc" is not a score. Nothing was changed.',
    )
  })

  it('says how many more there are', () => {
    const error = { row: 9, message: '"abc" is not a score.' }

    expect(describeErrors([error, error])).toBe(
      'Row 9: "abc" is not a score. 1 more error. Nothing was changed.',
    )
    expect(describeErrors([error, error, error])).toContain(' 2 more errors. ')
  })

  it('has no row to name for the file as a whole', () => {
    expect(describeErrors([{ row: null, message: 'The file is empty.' }])).toBe(
      'The file is empty. Nothing was changed.',
    )
  })
})

describe('how the file is named and separated', () => {
  const day = new Date(2026, 11, 2, 23, 59)

  it('is named after the match and the day of the device', () => {
    expect(csvFileName(FRIDAY, day)).toBe('Friday final 2026-12-02.csv')
    expect(csvFileName({ ...FRIDAY, name: '  ' }, day)).toBe('Untitled match 2026-12-02.csv')
    expect(csvFileName({ ...FRIDAY, name: '決勝' }, day)).toBe('決勝 2026-12-02.csv')
  })

  it('leaves out what a file name cannot hold', () => {
    expect(csvFileName({ ...FRIDAY, name: '../a/b\\c:d*e?"f<g>h|' }, day)).toBe(
      'a b c d e f g h 2026-12-02.csv',
    )
    expect(csvFileName({ ...FRIDAY, name: '///' }, day)).toBe('Untitled match 2026-12-02.csv')
  })

  it('takes a semicolon where decimals are written with a comma', () => {
    expect(separatorFor('1.5')).toBe(',')
    expect(separatorFor('1,5')).toBe(';')
  })
})
