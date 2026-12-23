'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import {
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { flushSync } from 'react-dom'
import {
  addPlayer,
  countPlayerScores,
  hasScoreAfter,
  isRoundComplete,
  lastScoredRound,
  parseScore,
  removePlayer,
  renamePlayer,
  reopenMatch,
  roundToFill,
} from '@/match/match'
import { LIMITS, type Player, type Snapshot } from '@/match/model'
import { bestScores, describeStandings, distanceOf, formatScore } from '@/match/standings'
import { useLeaving } from '@/motion/leave'
import { useMotion } from '@/motion/use-motion'
import { type MatchStore, newId } from '@/store/store'
import { useStoreState } from '@/store/use-store'
import { IconButton } from '@/ui/button'
import type { Said } from '@/ui/message'
import { AddRow } from './add-row'
import { type Cell, tabStop } from './cells'
import { useFittedNames } from './fit-names'
import { type Entry, press, type PadKey } from './pad'
import { type CellHandlers, PlayerRow } from './player-row'
import { ScorePad } from './score-pad'
import { reveal, showRound, useRounds } from './use-rounds'
import { countedScores } from './words'

/** The score being written. */
type Cursor = Cell &
  Omit<Entry, 'text'> & {
    /** The score from before the edit, for Escape. */
    before: number | null
    /** What was typed, while it says the same as the saved score. */
    draft: string | null
    /** The last keystroke was not a score, and changed nothing. */
    refused: boolean
    /** The count of undos when the edit began: one since then starts it over. */
    undos: number
  }

const cellOf = (input: HTMLElement): Cell => ({
  playerId: input.dataset.player!,
  round: Number(input.dataset.round),
})

const never = () => () => {}
const coarsePointer = () => window.matchMedia?.('(pointer: coarse)').matches ?? false

const ARROWS: Record<string, [rows: number, rounds: number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
}

/** How long a swipe has to rest before the round it came to counts, in ms. */
const RESTED = 120

/**
 * The board: the players and their scores, and the one place that decides when scores settle. An
 * ended match is shown locked.
 */
export function Board({
  store,
  shown = true,
  coming = false,
  onRound,
  say,
}: {
  store: MatchStore
  /** The Table is the window in view. */
  shown?: boolean
  /** The Table is on its way into view, as under a dragged toggle. */
  coming?: boolean
  /**
   * The score that completes a round is confirmed: called with what the Scoreboard showed before,
   * and with what settles the round, so that the board can be looked at as it lies first. Absent
   * where the Table is to stay.
   */
  onRound?: (before: Snapshot, settle: () => void) => void
  say: (said: Said) => void
}) {
  const { match, snapshot, settles, saved, undos } = useStoreState(store)
  const [written, setCursor] = useState<Cursor | null>(null)
  const [last, setLast] = useState<Cell | null>(null)
  // The screen's main pointer, until a pointer or a key says which one is in use.
  const coarse = useSyncExternalStore(never, coarsePointer, () => false)
  const [used, setTouch] = useState<boolean | null>(null)
  const touch = used ?? coarse
  // The pointer of a press on a score that does not have the focus yet: a finger, or not.
  const pressing = useRef<boolean | null>(null)
  const [said, setSaid] = useState({ settles, sentence: '' })
  const scroller = useRef<HTMLDivElement>(null)
  const adding = useRef<HTMLInputElement>(null)
  const hintLine = useRef<HTMLParagraphElement>(null)
  const motion = useMotion()

  // Set while rendering, so that it says what settled, and a later rename does not say it again.
  if (said.settles !== settles) setSaid({ settles, sentence: describeStandings(snapshot) })

  // A score that was taken back is written anew.
  let cursor = written
  if (cursor && cursor.undos !== undos) {
    const stored = match.players.find((player) => player.id === cursor!.playerId)
    cursor = {
      ...cursor,
      before: stored?.scores[cursor.round - 1] ?? null,
      draft: null,
      fresh: true,
      signed: false,
      refused: false,
      undos,
    }
    setCursor(cursor)
  }

  const locked = match.status === 'ended'
  const players = new Map(match.players.map((player) => [player.id, player]))
  const order = snapshot.standings.map((row) => row.id)
  const rounds = Array.from({ length: match.roundCount }, (_, index) => index + 1)
  // Another tab, or Undo, may have removed the score being written.
  const active =
    cursor && players.has(cursor.playerId) && cursor.round <= match.roundCount ? cursor : null
  const stop = tabStop(match, order, active ?? last)
  const padOpen = touch && active !== null && !locked
  // The round whose plane is the accent: the one being written, or the one whose turn it is.
  const filled = locked ? null : (active?.round ?? roundToFill(match))
  // A round that is being filled has no mark yet.
  const best = rounds.map((round) =>
    round === filled ? new Set<string>() : bestScores(match, round),
  )
  const addable = !locked && match.players.length < LIMITS.players

  const findCell = ({ playerId, round }: Cell) =>
    Array.from(
      scroller.current?.querySelectorAll<HTMLInputElement>(`input[data-round="${round}"]`) ?? [],
    ).find((input) => input.dataset.player === playerId)

  // The round whose turn it is, or once none is left, the last one that holds a score.
  const inPlay = () => filled ?? lastScoredRound(match)

  const { first, onScroll } = useRounds(scroller, match.roundCount, () => {
    const field = active && findCell(active)
    if (field) reveal(scroller.current!, field)
    else showRound(scroller.current!, inPlay())
  })

  const textOf = (player: Player, round: number): string => {
    const score = player.scores[round - 1]
    if (active?.playerId === player.id && active.round === round && active.draft !== null) {
      const typed = parseScore(active.draft)
      if (typed.ok && typed.score === score) return active.draft
    }
    return score === null ? '' : formatScore(score)
  }

  const focusCell = (cell: Cell) => findCell(cell)?.focus({ preventScroll: true })

  // The pad shrinks the board, and the columns that stay cover its edges.
  useLayoutEffect(() => {
    const field = active && findCell(active)
    if (field) reveal(scroller.current!, field)
  }, [padOpen, active, snapshot])

  // With no score being written, the round whose turn it is stays in view, or once none is left, the
  // last one that holds a score. It is brought there as the turn moves on, and not as the cursor
  // leaves a score.
  useFittedNames(scroller, match.players.map((player) => player.name).join('\n'))

  useLayoutEffect(() => {
    if ((shown || coming) && !active) showRound(scroller.current!, inPlay())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, coming, filled, match.roundCount])

  // A key ends the pad: a score asks for no system keyboard while the pad is there, so the key came
  // from a keyboard of its own. The next touch on a score brings the pad back.
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      // A press that brought no focus, as a swipe's, says nothing about what follows.
      pressing.current = null
      if (!(event.target as Element).closest?.('[data-score-pad]')) setTouch(false)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  /** The round the cursor is in, and whether it was complete when the cursor came. */
  const entered = useRef<{ round: number; complete: boolean } | null>(null)
  /** The round to go on with when the Table is shown again. */
  const resume = useRef<number | null>(null)

  /** A round is at its end when its last score arrives, and no later round has one yet. */
  const completes = (at = entered.current) => {
    const now = store.getState().match
    return (
      !!at &&
      !at.complete &&
      now.status === 'live' &&
      at.round <= now.roundCount &&
      isRoundComplete(now, at.round) &&
      !hasScoreAfter(now, at.round)
    )
  }

  /** Call the Scoreboard if the round that was left is now complete. */
  const finish = (at = entered.current) => {
    if (!onRound || !completes(at)) return false
    entered.current = null
    resume.current = at!.round + 1
    onRound(store.getState().snapshot, () => {
      // The settle is the Scoreboard's to show: the board does not move as it leaves.
      const board = scroller.current!
      board.dataset.still = ''
      store.settle()
      delete board.dataset.still
      ;(document.activeElement as HTMLElement | null)?.blur?.()
    })
    return true
  }

  // Back on the Table, the next round is in view with its first empty score ready to be typed.
  useEffect(() => {
    const round = resume.current
    if (!shown || round === null) return
    resume.current = null
    const now = store.getState()
    if (now.match.status !== 'live' || round > now.match.roundCount) return
    const empty = now.snapshot.standings.find(
      (row) => now.match.players.find((player) => player.id === row.id)?.scores[round - 1] === null,
    )
    if (empty) focusCell({ playerId: empty.id, round })
    // Once, as the Table comes into view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown])

  /**
   * The settle moment: the focus has gone from `round` to `next`. Anything but another score of the
   * same round, or the pad that writes it, settles.
   */
  const left = (round: number, next: EventTarget | null) => {
    const element = next instanceof HTMLElement ? next : null
    if (element?.dataset.round === String(round) || element?.closest('[data-score-pad]')) return
    store.endEdit()
    const at = entered.current
    if (!element?.dataset.round) {
      setCursor(null)
      entered.current = null
    } else if (at?.round === round && completes(at)) {
      // Once the focus has arrived where it was going.
      setTimeout(() => finish(at))
    }
    store.settle()
  }

  /** To the next player, after the last one to the next round, after the last round out. */
  const advance = (from: Cell) => {
    store.endEdit()
    if (finish()) return
    const rows = store.getState().snapshot.standings.map((row) => row.id)
    const next = rows[rows.indexOf(from.playerId) + 1]
    if (next) return focusCell({ playerId: next, round: from.round })
    store.settle()
    if (from.round === match.roundCount) return (document.activeElement as HTMLElement).blur()
    const lead = store.getState().snapshot.standings[0].id
    focusCell({ playerId: lead, round: from.round + 1 })
  }

  const move = ({ playerId, round }: Cell, [down, across]: [number, number]) => {
    const row = order[order.indexOf(playerId) + down]
    const column = round + across
    if (row && column >= 1 && column <= match.roundCount) focusCell({ playerId: row, round: column })
  }

  /** Save what was written into a score, or refuse it and keep the old one. */
  const write = (cell: Cell, { text, fresh, signed }: Entry) => {
    const typed = parseScore(text)
    if (!typed.ok) return setCursor((now) => now && { ...now, refused: true })
    store.setScore(cell.playerId, cell.round, typed.score)
    setCursor((now) => now && { ...now, draft: text, fresh, signed, refused: false })
  }

  const sayLocked = () =>
    say({
      text: 'The match has ended. Reopen it to change a score.',
      action: { label: 'Reopen', run: () => store.change(reopenMatch) },
    })

  const handlers: CellHandlers = {
    onFocus(event) {
      const cell = cellOf(event.currentTarget)
      const now = store.getState().match
      const player = now.players.find((p) => p.id === cell.playerId)!
      if (pressing.current !== null) setTouch(pressing.current)
      pressing.current = null
      if (entered.current?.round !== cell.round) {
        entered.current = { round: cell.round, complete: isRoundComplete(now, cell.round) }
      }
      setLast(cell)
      setCursor({
        ...cell,
        before: player.scores[cell.round - 1],
        draft: null,
        fresh: true,
        signed: false,
        refused: false,
        undos: store.getState().undos,
      })
      event.currentTarget.select()
      reveal(scroller.current!, event.currentTarget)
    },
    onBlur: (event: FocusEvent<HTMLInputElement>) =>
      left(cellOf(event.currentTarget).round, event.relatedTarget),
    onChange(event) {
      write(cellOf(event.currentTarget), {
        text: event.currentTarget.value,
        fresh: false,
        signed: false,
      })
    },
    onClick() {
      if (locked) sayLocked()
    },
    onPointerDown(event) {
      const finger = event.pointerType !== 'mouse'
      const input = event.currentTarget
      // Said before the focus, which is when a phone decides on its own keyboard.
      input.setAttribute('inputmode', finger || locked ? 'none' : 'numeric')
      // The pad follows the focus. Opened or closed at the press, it would move the score that is
      // pressed from under the finger.
      if (input === document.activeElement) setTouch(finger)
      else pressing.current = finger
    },
    onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
      if (event.nativeEvent.isComposing) return
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      const input = event.currentTarget
      const cell = cellOf(input)
      const arrow = ARROWS[event.key]
      if (arrow) {
        event.preventDefault()
        move(cell, arrow)
      } else if (locked) {
        if (/^[-0-9]$/.test(event.key)) sayLocked()
      } else if (event.key === 'Enter') {
        event.preventDefault()
        advance(cell)
      } else if (event.key === 'Escape' && active) {
        event.preventDefault()
        flushSync(() => {
          store.setScore(cell.playerId, cell.round, active.before)
          store.endEdit()
          setCursor({ ...active, draft: null, fresh: true, signed: false, refused: false })
        })
        input.select()
      }
    },
  }

  const pressPad = (key: PadKey) => {
    if (!active) return
    const text = textOf(players.get(active.playerId)!, active.round)
    write(active, press({ ...active, text }, key))
  }

  const done = () => {
    if (!active) return
    store.endEdit()
    if (finish()) return
    const input = findCell(active)
    if (input === document.activeElement) return input?.blur()
    left(active.round, null)
  }

  const remove = (player: Player, name: string, byKeyboard: boolean) => {
    const lost = countPlayerScores(player)
    flushSync(() => store.change((now) => removePlayer(now, player.id)))
    // A finger gets no keyboard opened. The rows are still where they were, so a focus that
    // scrolls would jump the board to them.
    if (byKeyboard) adding.current?.focus({ preventScroll: true })
    say({
      text: lost ? `${name} and ${countedScores(lost)} removed.` : `${name} removed.`,
      action: { label: 'Undo', run: () => store.undo() },
    })
  }

  // To the round beside the one in view. With the pad open the cursor goes along.
  const turn = (round: number) => {
    if (padOpen) focusCell({ playerId: active.playerId, round })
    else showRound(scroller.current!, round)
  }

  // A swipe with the pad open takes the cursor to the round it comes to rest on.
  const swiping = useRef(false)
  const rested = useRef<ReturnType<typeof setTimeout>>(undefined)
  const scrolled = () => {
    onScroll()
    clearTimeout(rested.current)
    if (!swiping.current || !padOpen) return
    rested.current = setTimeout(() => {
      swiping.current = false
      const element = scroller.current
      const width = element?.querySelector<HTMLElement>('thead [data-part="score"]')?.offsetWidth
      // Only where one round is in view at a time.
      if (!element || !width || !window.matchMedia?.('(width < 48rem)').matches) return
      const round = Math.round(element.scrollLeft / width) + 1
      if (round !== active.round) focusCell({ playerId: active.playerId, round })
    }, RESTED)
  }

  const hint =
    locked || snapshot.standings[0].rank !== null
      ? null
      : match.players.some((player) => !player.name.trim())
        ? 'Name your players, then enter round 1.'
        : 'Enter round 1.'
  // It leaves at the first settle.
  const line = useLeaving(hint, hintLine)

  return (
    <>
      <div className="board-block on-ink" data-panel>
        <div className="round-head">
          <IconButton
            label="Earlier round"
            disabled={first <= 1}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => turn(first - 1)}
          >
            <ChevronLeft aria-hidden size={20} />
          </IconButton>
          <p data-filled={first === filled || undefined}>
            Round {first} of {match.roundCount}
          </p>
          <IconButton
            label="Later round"
            disabled={first >= match.roundCount}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => turn(first + 1)}
          >
            <ChevronRight aria-hidden size={20} />
          </IconButton>
        </div>
        {/* What lies over the board while it moves is put beside it, here. */}
        <div className="board-area">
          <div
            ref={scroller}
            className="board-scroll"
            onScroll={scrolled}
            onTouchStart={() => (swiping.current = true)}
          >
            <table
              className="board-table"
              data-locked={locked || undefined}
              style={
                {
                  '--rounds': match.roundCount,
                  '--rows': match.players.length + (addable ? 1 : 0),
                  '--first': first,
                } as CSSProperties
              }
            >
              <caption className="sr-only">Scores by player and round</caption>
              <colgroup>
                <col data-part="rank" />
                <col data-part="name" />
                {rounds.map((round) => (
                  <col key={round} data-part="score" />
                ))}
                <col data-part="total" />
              </colgroup>
              <thead>
                <tr>
                  <th scope="col" data-part="rank">
                    <span className="sr-only">Rank</span>
                  </th>
                  <th scope="col" data-part="name">
                    <span>Player</span>
                  </th>
                  {rounds.map((round) => (
                    <th
                      key={round}
                      scope="col"
                      data-part="score"
                      data-col={round}
                      data-filled={round === filled || undefined}
                    >
                      <span>
                        <span className="sr-only">Round </span>
                        {round}
                      </span>
                    </th>
                  ))}
                  <th scope="col" data-part="total" data-col="total">
                    <span>Total</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {snapshot.standings.map((standing) => {
                  const player = players.get(standing.id)
                  if (!player) return null
                  const mine = active?.playerId === player.id
                  return (
                    <PlayerRow
                      key={player.id}
                      player={player}
                      number={match.players.indexOf(player) + 1}
                      standing={standing}
                      distance={distanceOf(standing, snapshot.standings)}
                      ended={locked}
                      scores={rounds.map((round) => ({
                        text: textOf(player, round),
                        filled: round === filled,
                        best: best[round - 1].has(player.id),
                      }))}
                      cursorRound={mine ? active.round : null}
                      typing={mine && active.draft !== null}
                      tabRound={stop.playerId === player.id ? stop.round : null}
                      refused={mine && active.refused}
                      // A locked score asks for no keyboard.
                      inputMode={touch || locked ? 'none' : 'numeric'}
                      locked={locked}
                      handlers={handlers}
                      onRename={(name) =>
                        store.change(
                          (now) => renamePlayer(now, player.id, name),
                          `name ${player.id}`,
                        )
                      }
                      onNamed={() => store.endEdit()}
                      onRemove={
                        !locked && match.players.length > 1
                          ? (byKeyboard) => remove(player, standing.name, byKeyboard)
                          : undefined
                      }
                    />
                  )
                })}
                {addable && (
                  <AddRow
                    field={adding}
                    rounds={match.roundCount}
                    filled={filled}
                    onAdd={(name) => store.change((now) => addPlayer(now, newId(), name))}
                  />
                )}
              </tbody>
            </table>
            <span id="best-score" hidden>
              Best score of the round
            </span>
          </div>
        </div>
      </div>

      <div className="board-status" data-pad={padOpen || undefined}>
        {!saved && <p role="alert">This browser is not saving the match. Keep the page open.</p>}
        {active?.refused && (
          <p role="alert" id="refused">
            A score is a whole number from −99,999 to 99,999. The old score is kept.
          </p>
        )}
        {line.shown && (
          <p ref={hintLine} className="hint" data-leaving={line.leaving || undefined}>
            {line.shown}
          </p>
        )}
      </div>

      {padOpen && (
        <ScorePad
          onKey={pressPad}
          onNext={() => advance(active)}
          onDone={done}
          onBlur={(event) => left(active.round, event.relatedTarget)}
        />
      )}

      {/* Heard also as the Table goes out of view. */}
      <p data-testid="announcement" aria-live="polite" className="sr-only">
        {said.sentence}
      </p>
      {motion && (
        <motion.TableMotion
          store={store}
          root={scroller}
          snapshot={snapshot}
          rounds={match.roundCount}
        />
      )}
    </>
  )
}
