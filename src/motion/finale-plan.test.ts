import { describe, expect, it } from 'vitest'
import { planFinale } from './finale-plan'

const tokens = { step: 0.3, travel: 0.6 }
const plan = (players: number, champions = 1) => planFinale(players, champions, tokens)

const everyMatch = [1, 2, 3, 4, 5, 6, 7, 8].flatMap((players) =>
  Array.from({ length: players }, (_, i) => [players, i + 1] as const),
)

describe('the drops', () => {
  it('go from the last rank up, and leave the last two standing', () => {
    expect(plan(6).drops.map((drop) => drop.place)).toEqual([5, 4, 3, 2])
  })

  it('come faster and faster', () => {
    const { drops } = plan(8)
    const gaps = drops.slice(1).map((drop, i) => drop.at - drops[i].at)

    for (let i = 1; i < gaps.length; i++) expect(gaps[i]).toBeLessThan(gaps[i - 1])
    for (let i = 1; i < drops.length; i++) {
      expect(drops[i].duration).toBeLessThanOrEqual(drops[i - 1].duration)
    }
  })

  it('take no champion', () => {
    expect(plan(6, 3).drops.map((drop) => drop.place)).toEqual([5, 4, 3])
    expect(plan(4, 4).drops).toEqual([])
  })

  it.each([1, 2])('are none with %d players', (players) => {
    expect(plan(players).drops).toEqual([])
  })
})

describe('the hold', () => {
  it('is 600 ms between the last drop and the sweep', () => {
    const { drops, sweep } = plan(6)
    const last = drops.at(-1)!

    expect(sweep.at - (last.at + last.duration)).toBeCloseTo(0.6)
    expect(plan(2).sweep.at).toBeCloseTo(0.6)
  })
})

describe('the length', () => {
  it('is 5 seconds with 6 players', () => {
    expect(plan(6).end).toBeCloseTo(5)
  })

  it.each(everyMatch)('is never over 7 seconds: %d players, %d champions', (players, champions) => {
    expect(plan(players, champions).end).toBeLessThanOrEqual(7)
  })

  it('is shorter with fewer players', () => {
    const ends = [1, 2, 3, 4, 5, 6, 7, 8].map((players) => plan(players).end)

    for (let i = 1; i < ends.length; i++) expect(ends[i]).toBeGreaterThan(ends[i - 1])
  })

  it.each(everyMatch)('covers every part of it: %d players, %d champions', (players, champions) => {
    const { drops, sweep, rows, merge, name, total, standings, end } = plan(players, champions)
    const parts = [
      ...drops,
      sweep,
      merge,
      name,
      total,
      { at: standings.at + (players - 1) * standings.apart, duration: standings.duration },
    ]

    for (const part of parts) expect(part.at + part.duration).toBeLessThanOrEqual(end + 1e-9)
    expect(rows.at).toBeGreaterThanOrEqual(sweep.at + sweep.duration - 1e-9)
    expect(merge.at).toBeGreaterThan(rows.at)
    expect(name.at).toBeGreaterThanOrEqual(merge.at + merge.duration - 1e-9)
  })
})
