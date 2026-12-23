'use client'

import { Plus } from 'lucide-react'
import {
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
  parseScore,
  removePlayer,
  renamePlayer,
} from '@/match/match'
import { LIMITS, type Player } from '@/match/model'
import { describeStandings } from '@/match/standings'
import { useTravellingFrame } from '@/motion/frame'
import { useLeaving } from '@/motion/leave'
import { useMotion } from '@/motion/use-motion'
import { type MatchStore, newId } from '@/store/store'
import { Button } from '@/ui/button'
import { ConfirmDialog, type Question } from '@/ui/confirm-dialog'
import { Panel } from '@/ui/panel'
import { type Cell, tabStop } from './cells'
import { type Entry, press, type PadKey } from './pad'
import { type CellHandlers, PlayerRow } from './player-row'
import { ScorePad } from './score-pad'

/** The score being written. */
type Cursor = Cell &
  Omit<Entry, 'text'> & {
    /** The score from before the edit, for Escape. */
    before: number | null
    /** What was typed, while it says the same as the saved score. */
    draft: string | null
    /** The last keystroke was not a score, and changed nothing. */
    refused: boolean
  }

const cellOf = (input: HTMLElement): Cell => ({
  playerId: input.dataset.player!,
  round: Number(input.dataset.round),
})

export const countedScores = (count: number) => (count === 1 ? '1 score' : `${count} scores`)

const never = () => () => {}
const coarsePointer = () => window.matchMedia?.('(pointer: coarse)').matches ?? false

const ARROWS: Record<string, [rows: number, rounds: number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
}

/**
 * The panel where players and scores are edited, and the one that decides when scores settle. An
 * ended match is shown locked.
 */
export function TablePanel({
  store,
  shown = true,
  tabbed = false,
}: {
  store: MatchStore
  /** It is the panel that a tab has opened, where there are tabs. */
  shown?: boolean
  tabbed?: boolean
}) {
  const { match, snapshot, settles, saved } = useSyncExternalStore(
    store.subscribe,
    store.getState,
    store.getState,
  )
  const [cursor, setCursor] = useState<Cursor | null>(null)
  const [last, setLast] = useState<Cell | null>(null)
  // The screen's main pointer, until a pointer or a key says which one is in use.
  const coarse = useSyncExternalStore(never, coarsePointer, () => false)
  const [used, setTouch] = useState<boolean | null>(null)
  const touch = used ?? coarse
  // The pointer of a press on a score that does not have the focus yet: a finger, or not.
  const pressing = useRef<boolean | null>(null)
  const [question, setQuestion] = useState<Question | null>(null)
  const [said, setSaid] = useState({ settles, sentence: '' })
  const grid = useRef<HTMLDivElement>(null)
  const addPlayerButton = useRef<HTMLButtonElement>(null)
  const hintLine = useRef<HTMLParagraphElement>(null)
  const motion = useMotion()

  // Set while rendering, so that it says what settled, and a later rename does not say it again.
  if (said.settles !== settles) setSaid({ settles, sentence: describeStandings(snapshot) })

  const locked = match.status === 'ended'
  const players = new Map(match.players.map((player) => [player.id, player]))
  const order = snapshot.standings.map((row) => row.id)
  const rounds = Array.from({ length: match.roundCount }, (_, index) => index + 1)
  // Another tab may have removed the score being written.
  const active =
    cursor && players.has(cursor.playerId) && cursor.round <= match.roundCount ? cursor : null
  const stop = tabStop(match, order, active ?? last)
  const padOpen = touch && active !== null && !locked

  const textOf = (player: Player, round: number): string => {
    const score = player.scores[round - 1]
    if (active?.playerId === player.id && active.round === round && active.draft !== null) {
      const typed = parseScore(active.draft)
      if (typed.ok && typed.score === score) return active.draft
    }
    return score === null ? '' : String(score)
  }

  const findCell = ({ playerId, round }: Cell) =>
    Array.from(
      grid.current?.querySelectorAll<HTMLInputElement>(`input[data-round="${round}"]`) ?? [],
    ).find((input) => input.dataset.player === playerId)

  const focusCell = (cell: Cell) => findCell(cell)?.focus()

  // The pad shrinks the grid, and the sticky columns cover its edges. The last is as wide as the
  // largest total needs.
  useLayoutEffect(() => {
    if (!active) return
    const total = grid.current?.querySelector<HTMLElement>('th[data-col="total"]')
    if (total) grid.current!.style.scrollPaddingRight = `${total.offsetWidth}px`
    findCell(active)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [padOpen, active, snapshot])

  // A round that comes or goes is at the far end: it is brought into view, unless a score elsewhere
  // is being written.
  const seenRounds = useRef(match.roundCount)
  useLayoutEffect(() => {
    if (seenRounds.current === match.roundCount) return
    seenRounds.current = match.roundCount
    const element = grid.current!
    if (!element.contains(document.activeElement)) element.scrollLeft = element.scrollWidth
  }, [match.roundCount])

  const frame = useTravellingFrame(
    grid,
    active ? `${active.playerId} ${active.round}` : null,
    () => (active ? findCell(active) : null),
  )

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

  /**
   * The settle moment: the focus has gone from `round` to `next`. Anything but another score of the
   * same round, or the pad that writes it, settles.
   */
  const left = (round: number, next: EventTarget | null) => {
    const element = next instanceof HTMLElement ? next : null
    if (element?.dataset.round === String(round) || element?.closest('[data-score-pad]')) return
    if (!element?.dataset.round) setCursor(null)
    store.settle()
  }

  /** To the next player, after the last one to the next round, after the last round out. */
  const advance = (from: Cell) => {
    const rows = store.getState().snapshot.standings.map((row) => row.id)
    const next = rows[rows.indexOf(from.playerId) + 1]
    if (next) return focusCell({ playerId: next, round: from.round })
    store.settle()
    if (from.round === match.roundCount) return (document.activeElement as HTMLElement).blur()
    const first = store.getState().snapshot.standings[0].id
    focusCell({ playerId: first, round: from.round + 1 })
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

  const handlers: CellHandlers = {
    onFocus(event) {
      const cell = cellOf(event.currentTarget)
      const player = store.getState().match.players.find((p) => p.id === cell.playerId)!
      if (pressing.current !== null) setTouch(pressing.current)
      pressing.current = null
      setLast(cell)
      setCursor({
        ...cell,
        before: player.scores[cell.round - 1],
        draft: null,
        fresh: true,
        signed: false,
        refused: false,
      })
      event.currentTarget.select()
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
      } else if (event.key === 'Enter') {
        event.preventDefault()
        advance(cell)
      } else if (event.key === 'Escape' && cursor) {
        event.preventDefault()
        flushSync(() => {
          store.setScore(cell.playerId, cell.round, cursor.before)
          setCursor({ ...cursor, draft: null, fresh: true, signed: false, refused: false })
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
    const input = findCell(active)
    if (input === document.activeElement) return input?.blur()
    left(active.round, null)
  }

  const askToRemove = (player: Player, name: string) => {
    const remove = () => {
      flushSync(() => store.change((now) => removePlayer(now, player.id)))
      // The rows are still where they were, so a focus that scrolls would jump the grid to them.
      addPlayerButton.current?.focus({ preventScroll: true })
    }
    const lost = countPlayerScores(player)
    if (lost === 0) return remove()
    setQuestion({
      sentence: `Remove ${name} and ${countedScores(lost)}?`,
      action: `Remove ${name}`,
      act: remove,
    })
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
      <Panel name="table" title="Table" shown={shown} tabbed={tabbed} className="panel-table">
        {/* What lies over the grid while it moves is put beside it, here. */}
        <div className="table-area">
          <div ref={grid} className="table-scroll">
            <table className="border-separate border-spacing-0">
              <caption className="sr-only">Scores by player and round</caption>
              <thead className="text-sm">
                <tr>
                  <th scope="col" className="sticky top-0 left-0 z-30 bg-field">
                    <div className="grid-head w-(--rank)">
                      <span className="sr-only">Rank</span>
                    </div>
                  </th>
                  <th scope="col" className="sticky top-0 left-(--rank) z-30 bg-field text-left">
                    <div className="grid-head w-(--name) justify-start px-2">Player</div>
                  </th>
                  {rounds.map((round) => (
                    <th
                      key={round}
                      scope="col"
                      data-col={round}
                      // The round being written.
                      className={`sticky top-0 z-20 ${round === active?.round ? 'bg-ink text-field' : 'bg-field'}`}
                    >
                      <div className="grid-head w-(--round)">
                        <span className="sr-only">Round </span>
                        {round}
                      </div>
                    </th>
                  ))}
                  <th scope="col" data-col="total" className="sticky top-0 right-0 z-30 bg-field">
                    <div className="grid-head min-w-(--total) justify-end px-2">Total</div>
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
                      texts={rounds.map((round) => textOf(player, round))}
                      cursorRound={mine ? active.round : null}
                      tabRound={stop.playerId === player.id ? stop.round : null}
                      refused={mine && active.refused}
                      // A locked score asks for no keyboard.
                      inputMode={touch || locked ? 'none' : 'numeric'}
                      locked={locked}
                      handlers={handlers}
                      onRename={(name) => store.change((now) => renamePlayer(now, player.id, name))}
                      onRemove={
                        !locked && match.players.length > 1
                          ? () => askToRemove(player, standing.name)
                          : undefined
                      }
                    />
                  )
                })}
                {!locked && match.players.length < LIMITS.players && (
                  <tr data-add>
                    <td colSpan={2} className="sticky left-0 z-10 bg-field">
                      <div className="grid-box flex items-center px-1">
                        <Button
                          ref={addPlayerButton}
                          icon={<Plus aria-hidden size={20} />}
                          onClick={() => store.change((now) => addPlayer(now, newId()))}
                          className="add-player"
                        >
                          Add player
                        </Button>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            <span
              ref={frame}
              aria-hidden
              className="score-frame"
              data-invalid={active?.refused || undefined}
              data-locked={locked || undefined}
              hidden
            />
          </div>
        </div>

        <div className="table-status edge text-sm" data-pad={padOpen || undefined}>
          {!saved && (
            <p role="alert" className="text-accent-text">
              This browser is not saving the match. Keep the page open.
            </p>
          )}
          {active?.refused && (
            <p role="alert" id="refused" className="text-accent-text">
              A score is a whole number from −99,999 to 99,999. The old score is kept.
            </p>
          )}
          {line.shown && (
            <p ref={hintLine} className="hint" data-leaving={line.leaving || undefined}>
              {line.shown}
            </p>
          )}
          {locked && <p>The match has ended. Scores are locked.</p>}
        </div>

        {padOpen && (
          <ScorePad
            onKey={pressPad}
            onNext={() => advance(active)}
            onDone={done}
            onBlur={(event) => left(active.round, event.relatedTarget)}
          />
        )}
      </Panel>
      {/* Outside the panel: a settle is also said as its panel goes out of view. */}
      <p data-testid="announcement" aria-live="polite" className="sr-only">
        {said.sentence}
      </p>
      {question && <ConfirmDialog question={question} onClose={() => setQuestion(null)} />}
      {motion && (
        <motion.TableMotion
          store={store}
          root={grid}
          snapshot={snapshot}
          rounds={match.roundCount}
        />
      )}
    </>
  )
}
