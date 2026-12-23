import { describe, expect, it, vi } from 'vitest'
import {
  addPlayer,
  endMatch,
  newMatch,
  renamePlayer,
  reopenMatch,
  setRoundCount,
  setWinRule,
} from '@/match/match'
import { createStore } from './store'
import { fakeChannels, memoryStorage } from './testing'

function open(storage = memoryStorage(), channel = fakeChannels()()) {
  let next = 0
  return createStore({ storage, channel, newId: () => `id${next++}` })
}

const totals = (store: ReturnType<typeof open>) =>
  store.getState().snapshot.standings.map((row) => [row.name, row.total])

const stored = (storage: Storage) => JSON.parse(storage.getItem('salip.match')!)

describe('a first visit', () => {
  it('opens an empty match with two players and writes nothing yet', () => {
    const storage = memoryStorage()

    const { match, snapshot, previous, fresh, saved } = open(storage).getState()

    expect(match.players.map((player) => [player.id, player.name])).toEqual([
      ['id0', ''],
      ['id1', ''],
    ])
    expect(snapshot.standings).toHaveLength(2)
    expect({ previous, fresh, saved }).toEqual({ previous: null, fresh: true, saved: true })
    expect(storage.getItem('salip.match')).toBeNull()
  })

  // The page is drawn before there is a store: the same identifiers keep its blocks where they are.
  it('takes the identifiers it is given for those two players', () => {
    const store = createStore({
      storage: memoryStorage(),
      channel: null,
      newId: () => 'later',
      firstIds: ['one', 'two'],
    })

    expect(store.getState().match.players.map((player) => player.id)).toEqual(['one', 'two'])
  })
})

describe('the stored match', () => {
  it('is written at every change and found again', () => {
    const storage = memoryStorage()
    const store = open(storage)

    store.change((match) => renamePlayer(match, 'id0', 'Raka'))
    store.setScore('id0', 1, 12)

    expect(stored(storage).players[0].scores[0]).toBe(12)
    const again = open(storage)
    expect(again.getState().match).toEqual(store.getState().match)
    expect(again.getState().fresh).toBe(false)
  })

  it('settles when the page opens again in the middle of a round', () => {
    const storage = memoryStorage()
    open(storage).setScore('id1', 1, 9)

    expect(totals(open(storage))).toEqual([
      ['Player 2', 9],
      ['Player 1', 0],
    ])
  })

  /** As a match was stored before its name went: nothing was released, so there is no migration. */
  const NAMED =
    '{"version":1,"name":"Friday","winRule":"highest","status":"live","roundCount":1,"players":[{"id":"a","name":"","scores":[null]}]}'

  it.each([['{"version":'], ['{"version":2}'], ['null'], [NAMED]])(
    'is set aside when it reads %s, and a new one starts',
    (broken) => {
      const storage = memoryStorage({ 'salip.match': broken })

      const store = open(storage)

      expect(store.getState().match.players).toHaveLength(2)
      expect(store.getState().setAside).toBe(true)
      expect(storage.getItem('salip.match.broken')).toBe(broken)
      expect(storage.getItem('salip.match')).toBeNull()
    },
  )

  it('is said to be set aside even when there is no room to keep it', () => {
    const storage = memoryStorage({ 'salip.match': 'null' })
    storage.setItem = () => {
      throw new Error('QuotaExceededError')
    }

    expect(open(storage).getState().setAside).toBe(true)
  })

  it('is not said to be set aside when it reads well, or when there is none', () => {
    const storage = memoryStorage()

    expect(open(storage).getState().setAside).toBe(false)
    open(storage).change((match) => renamePlayer(match, 'id0', 'Raka'))
    expect(open(storage).getState().setAside).toBe(false)
  })

  it('keeps scoring, and says so, when the browser refuses to save', () => {
    const storage = memoryStorage()
    storage.setItem = () => {
      throw new Error('QuotaExceededError')
    }
    const store = open(storage)

    store.setScore('id0', 1, 4)
    store.settle()

    expect(store.getState().saved).toBe(false)
    expect(totals(store)[0]).toEqual(['Player 1', 4])
  })

  it('starts a new match when the browser refuses to read', () => {
    const storage = memoryStorage()
    storage.getItem = () => {
      throw new Error('SecurityError')
    }

    expect(open(storage).getState().match.players).toHaveLength(2)
  })
})

describe('settling', () => {
  it('keeps the old totals and order while scores are typed', () => {
    const store = open()
    const before = store.getState().snapshot

    store.setScore('id1', 1, 30)

    expect(store.getState().match.players[1].scores[0]).toBe(30)
    expect(store.getState().snapshot).toBe(before)
  })

  it('renews totals and order at once, and keeps the snapshot before', () => {
    const store = open()
    const before = store.getState().snapshot
    store.setScore('id1', 1, 30)

    store.settle()

    const { previous, settles } = store.getState()
    expect(totals(store)).toEqual([
      ['Player 2', 30],
      ['Player 1', 0],
    ])
    expect(previous).toBe(before)
    expect(settles).toBe(1)
  })

  it('changes nothing when nothing has moved', () => {
    const store = open()
    store.setScore('id1', 1, 30)
    store.settle()
    const settled = store.getState()
    const listener = vi.fn()
    store.subscribe(listener)

    store.settle()

    expect(store.getState()).toBe(settled)
    expect(listener).not.toHaveBeenCalled()
  })

  it.each([
    ['a rename', (s: ReturnType<typeof open>) => s.change((m) => renamePlayer(m, 'id0', 'Raka'))],
    ['a new player', (s: ReturnType<typeof open>) => s.change((m) => addPlayer(m, 'new'))],
    ['the removal of a scored round', (s: ReturnType<typeof open>) => s.change((m) => setRoundCount(m, 3))],
    ['the win rule', (s: ReturnType<typeof open>) => s.change((m) => setWinRule(m, 'lowest'))],
  ])('is not waited for after %s, which counts as no settle', (_, act) => {
    const store = open()
    store.setScore('id1', 5, 30)
    store.settle()
    const before = store.getState().snapshot

    act(store)

    expect(store.getState().previous).toBe(before)
    expect(store.getState().snapshot).not.toBe(before)
    expect(store.getState().settles).toBe(1)
  })

  it('takes no new snapshot for a change that nothing shows', () => {
    const store = open()
    const before = store.getState().snapshot

    store.change((match) => setRoundCount(match, 3))

    expect(store.getState().match.roundCount).toBe(3)
    expect(store.getState().snapshot).toBe(before)
  })

  it('tells its subscribers until they leave', () => {
    const store = open()
    const listener = vi.fn()
    const leave = store.subscribe(listener)

    store.setScore('id0', 1, 1)
    leave()
    store.settle()

    expect(listener).toHaveBeenCalledTimes(1)
  })
})

describe('a change made in another tab', () => {
  function twoTabs() {
    const storage = memoryStorage()
    const connect = fakeChannels()
    return [open(storage, connect()), open(storage, connect())]
  }

  it('shows a typed score, and settles when the other tab does', () => {
    const [here, there] = twoTabs()
    there.change((match) => renamePlayer(match, 'id0', 'Raka'))
    expect(here.getState().match.players[0].name).toBe('Raka')
    expect(here.getState().snapshot.standings[0].name).toBe('Raka')

    there.setScore('id0', 1, 7)

    expect(here.getState().match.players[0].scores[0]).toBe(7)
    expect(totals(here)[0]).toEqual(['Raka', 0])

    there.settle()

    expect(totals(here)[0]).toEqual(['Raka', 7])
    expect(here.getState().settles).toBe(1)
  })

  it('is built on, not overwritten', () => {
    const [here, there] = twoTabs()
    there.change((match) => renamePlayer(match, 'id1', 'Dina'))

    here.setScore('id0', 1, 3)

    expect(there.getState().match.players[1].name).toBe('Dina')
    expect(there.getState().match.players[0].scores[0]).toBe(3)
  })

  it.each([[null], [{ kind: 'change', match: { version: 1 } }], [{ kind: 'change' }]])(
    'is ignored when it is %j',
    (message) => {
      const connect = fakeChannels()
      const store = open(memoryStorage(), connect())
      const before = store.getState()

      connect().postMessage(message)

      expect(store.getState()).toBe(before)
    },
  )
})

describe('undo', () => {
  const names = (store: ReturnType<typeof open>) =>
    store.getState().match.players.map((player) => player.name)
  const rounds = (store: ReturnType<typeof open>, player = 0) =>
    store.getState().match.players[player].scores.slice(0, 2)
  const rename = (store: ReturnType<typeof open>, name: string) =>
    store.change((match) => renamePlayer(match, 'id0', name))

  it('has nothing to take back when the page opens', () => {
    const store = open()
    const before = store.getState()
    expect(before.canUndo).toBe(false)

    store.undo()

    expect(store.getState()).toBe(before)
  })

  it('takes back the changes one by one, the newest first, and saves each', () => {
    const storage = memoryStorage()
    const store = open(storage)
    store.change((match) => addPlayer(match, 'x'))
    store.change((match) => setWinRule(match, 'lowest'))
    expect(store.getState().canUndo).toBe(true)

    store.undo()
    expect(store.getState().match.winRule).toBe('highest')
    expect(store.getState().match.players).toHaveLength(3)
    expect(stored(storage).winRule).toBe('highest')

    store.undo()
    expect(store.getState().match.players).toHaveLength(2)
    expect(store.getState().canUndo).toBe(false)
  })

  it('settles what it takes back, and counts it as a settle', () => {
    const store = open()
    store.setScore('id1', 1, 9)
    store.endEdit()
    store.settle()

    store.undo()

    expect(totals(store)).toEqual([
      ['Player 1', 0],
      ['Player 2', 0],
    ])
    expect(store.getState().snapshot.standings[0].rank).toBeNull()
    expect(store.getState().settles).toBe(2)
  })

  it('takes a typed score back in one step, not key by key', () => {
    const store = open()
    store.setScore('id0', 1, 1)
    store.setScore('id0', 1, 12)
    store.setScore('id0', 1, 125)

    store.undo()

    expect(rounds(store)).toEqual([null, null])
    expect(store.getState().canUndo).toBe(false)
  })

  it('starts a new step once a score is confirmed, and at every other score', () => {
    const store = open()
    store.setScore('id0', 1, 4)
    store.endEdit()
    store.setScore('id0', 1, 40)
    store.setScore('id0', 2, 7)

    store.undo()
    expect(rounds(store)).toEqual([40, null])
    store.undo()
    expect(rounds(store)).toEqual([4, null])
    store.undo()
    expect(rounds(store)).toEqual([null, null])
  })

  // As Escape does, or a digit typed and deleted again.
  it('keeps no step for an edit that ends where it began', () => {
    const store = open()
    rename(store, 'Raka')
    store.setScore('id0', 1, 4)
    store.setScore('id0', 1, null)
    store.endEdit()

    store.undo()

    expect(names(store)).toEqual(['', ''])
    expect(store.getState().canUndo).toBe(false)
  })

  it('takes what was typed into one field as one step, where it is told the field', () => {
    const store = open()
    for (const name of ['D', 'Di', 'Din', 'Dina']) {
      store.change((match) => renamePlayer(match, 'id0', name), 'name id0')
    }
    store.endEdit()
    store.change((match) => renamePlayer(match, 'id1', 'Raka'), 'name id1')

    store.undo()
    expect(names(store)).toEqual(['Dina', ''])
    store.undo()
    expect(names(store)).toEqual(['', ''])
  })

  it('keeps the newest 50', () => {
    const store = open()
    for (let i = 1; i <= 51; i++) store.change((match) => renamePlayer(match, 'id0', `n${i}`))

    let steps = 0
    while (store.getState().canUndo) {
      store.undo()
      steps++
    }

    expect(steps).toBe(50)
    expect(names(store)[0]).toBe('n1')
  })

  it('keeps no step for what changes nothing', () => {
    const store = open()

    store.change((match) => setWinRule(match, 'highest'))
    store.setScore('id0', 1, null)

    expect(store.getState().canUndo).toBe(false)
  })

  it('takes back a new match, an end, and a reopening', () => {
    const store = open()
    store.setScore('id0', 1, 5)
    store.change(endMatch)
    store.change(reopenMatch)
    store.change((match) => newMatch(match, () => 'fresh', null))

    store.undo()
    expect(store.getState().match.status).toBe('live')
    expect(rounds(store)).toEqual([5, null])
    store.undo()
    expect(store.getState().match.status).toBe('ended')
    store.undo()
    expect(store.getState().match.status).toBe('live')
  })

  it('reaches the other tabs, which settle it and keep no list of their own any more', () => {
    const storage = memoryStorage()
    const connect = fakeChannels()
    const [here, there] = [open(storage, connect()), open(storage, connect())]
    there.change((match) => setWinRule(match, 'lowest'))
    here.setScore('id1', 1, 9)
    here.settle()
    expect(there.getState().canUndo).toBe(false)

    here.undo()

    expect(there.getState().match).toEqual(here.getState().match)
    expect(totals(there)).toEqual(totals(here))
  })

  it('empties its list at a change from another tab, not at a settle from there', () => {
    const storage = memoryStorage()
    const connect = fakeChannels()
    const [here, there] = [open(storage, connect()), open(storage, connect())]
    here.setScore('id0', 1, 3)

    there.settle()
    expect(here.getState().canUndo).toBe(true)

    there.setScore('id1', 1, 4)
    expect(here.getState().canUndo).toBe(false)
    here.undo()
    expect(rounds(here)).toEqual([3, null])
  })
})
