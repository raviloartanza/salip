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
  countScoresAfter,
  parseScore,
  removePlayer,
  renamePlayer,
  setRoundCount,
} from '@/match/match'
import { LIMITS, type Player } from '@/match/model'
import { describeStandings } from '@/match/standings'
import { Brackets } from '@/motion/brackets'
import { useMotion } from '@/motion/use-motion'
import { type MatchStore, newId } from '@/store/store'
import { IconButton, MainButton } from '@/ui/button'
import { ConfirmDialog, type Question } from '@/ui/confirm-dialog'
import { type Cell, tabStop } from './cells'
import { type Entry, press, type PadKey } from './pad'
import { type CellHandlers, PlayerRow } from './player-row'
import { RoundStepper } from './round-stepper'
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

const scores = (count: number) => (count === 1 ? '1 score' : `${count} scores`)

const never = () => () => {}
const coarsePointer = () => window.matchMedia?.('(pointer: coarse)').matches ?? false

const ARROWS: Record<string, [rows: number, rounds: number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
}

/**
 * The panel where the match is edited, and the one that decides when scores settle. An ended match is
 * shown locked, with the offer of a new one.
 */
export function TablePanel({ store, onNewMatch }: { store: MatchStore; onNewMatch: () => void }) {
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
  const [question, setQuestion] = useState<Question | null>(null)
  const [said, setSaid] = useState({ settles, sentence: '' })
  const grid = useRef<HTMLDivElement>(null)
  const addPlayerButton = useRef<HTMLButtonElement>(null)
  const motion = useMotion()

  // Set while rendering, so that it says what settled, and a later rename does not say it again.
  if (said.settles !== settles) setSaid({ settles, sentence: describeStandings(snapshot) })

  const locked = match.status === 'ended'
  const players = new Map(match.players.map((player) => [player.id, player]))
  const order = snapshot.standings.map((row) => row.id)
  const rounds = Array.from({ length: match.roundCount }, (_, index) => index + 1)
  const addColumn = !locked && match.roundCount < LIMITS.rounds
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

  // The pad shrinks the grid, and the sticky columns cover its edges.
  useLayoutEffect(() => {
    if (!active) return
    findCell(active)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [padOpen, active, snapshot])

  // A key ends the pad: a score asks for no system keyboard while the pad is there, so the key came
  // from a keyboard of its own. The next touch on a score brings the pad back.
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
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
    onPointerDown: (event) => setTouch(event.pointerType !== 'mouse'),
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
      addPlayerButton.current?.focus()
    }
    const lost = countPlayerScores(player)
    if (lost === 0) return remove()
    setQuestion({
      sentence: `Remove ${name} and ${scores(lost)}?`,
      action: `Remove ${name}`,
      act: remove,
    })
  }

  const changeRounds = (wanted: number) => {
    const count = Math.min(LIMITS.rounds, Math.max(1, wanted))
    const change = () => store.change((now) => setRoundCount(now, count))
    const lost = countScoresAfter(match, count)
    if (lost === 0) return change()
    const gone = match.roundCount - count
    setQuestion({
      sentence:
        gone === 1
          ? `Remove round ${match.roundCount} and ${scores(lost)}?`
          : `Remove rounds ${count + 1} to ${match.roundCount} and ${scores(lost)}?`,
      action: gone === 1 ? `Remove round ${match.roundCount}` : `Remove ${gone} rounds`,
      act: change,
    })
  }

  const hint =
    locked || snapshot.round.last > 0
      ? null
      : !match.name.trim()
        ? 'Name the match and players, then enter round 1.'
        : match.players.some((player) => !player.name.trim())
          ? 'Name your players, then enter round 1.'
          : 'Enter round 1.'

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <div className="edge flex min-h-0 flex-1 flex-col pt-4 lg:pt-6">
        <div ref={grid} className="table-scroll">
          <table className="border-separate border-spacing-0">
            <caption className="sr-only">Scores by player and round</caption>
            <thead className="label on-surface text-muted">
              <tr>
                <th scope="col" className="sticky top-0 left-0 z-30 bg-surface">
                  <div className="grid-head w-(--rank) border-l">
                    <span className="sr-only">Rank</span>
                  </div>
                </th>
                <th scope="col" className="sticky top-0 left-(--rank) z-30 bg-surface text-left">
                  <div className="grid-head w-(--name) justify-start px-2">Player</div>
                </th>
                {rounds.map((round) => (
                  <th
                    key={round}
                    scope="col"
                    className={`sticky top-0 z-20 ${round === active?.round ? 'bg-lane text-text' : 'bg-surface'}`}
                  >
                    <div className="grid-head w-(--round)">
                      <span className="sr-only">Round </span>
                      {round}
                    </div>
                  </th>
                ))}
                {addColumn && (
                  <td className="sticky top-0 z-20 bg-surface">
                    <div className="grid-head w-11">
                      <IconButton label="Add round" onClick={() => changeRounds(match.roundCount + 1)}>
                        <Plus aria-hidden size={20} />
                      </IconButton>
                    </div>
                  </td>
                )}
                <th scope="col" className="sticky top-0 right-0 z-30 bg-surface">
                  <div className="grid-head min-w-(--total) justify-end border-l px-2">Total</div>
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
                    activeRound={active?.round ?? null}
                    cursorRound={mine ? active.round : null}
                    tabRound={stop.playerId === player.id ? stop.round : null}
                    refused={mine && active.refused}
                    // A locked score asks for no keyboard.
                    inputMode={touch || locked ? 'none' : 'numeric'}
                    locked={locked}
                    addColumn={addColumn}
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
                <tr>
                  <td colSpan={2} className="sticky left-0 z-10 bg-background">
                    <button
                      ref={addPlayerButton}
                      type="button"
                      onClick={() => store.change((now) => addPlayer(now, newId()))}
                      className="grid-box lifts caps flex w-full items-center gap-2 border-l px-3 text-sm"
                    >
                      <Plus aria-hidden size={20} />
                      Add player
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <Brackets />
        </div>

        <div
          className={`flex shrink-0 flex-col-reverse gap-3 md:flex-row-reverse md:items-center md:justify-between md:gap-6 ${padOpen ? 'pt-3 pb-3 max-md:py-2' : 'table-foot pt-3'}`}
        >
          <div className={padOpen ? 'max-md:hidden' : ''}>
            {locked ? (
              // One orange button: what comes after an ended match.
              <MainButton onClick={onNewMatch} className="max-md:w-full">
                New match
              </MainButton>
            ) : (
              <RoundStepper count={match.roundCount} onCount={changeRounds} />
            )}
          </div>
          <div className="flex flex-col gap-1 text-sm">
            {!saved && (
              <p role="alert" className="text-action-text">
                This browser is not saving the match. Keep the page open.
              </p>
            )}
            {active?.refused && (
              <p role="alert" id="refused" className="text-action-text">
                A score is a whole number from −99,999 to 99,999. The old score is kept.
              </p>
            )}
            {hint && <p className={`text-muted ${padOpen ? 'max-md:hidden' : ''}`}>{hint}</p>}
            {locked && <p className="text-muted">The match has ended. Scores are locked.</p>}
          </div>
        </div>
      </div>

      {padOpen && (
        <ScorePad
          onKey={pressPad}
          onNext={() => advance(active)}
          onDone={done}
          onBlur={(event) => left(active.round, event.relatedTarget)}
        />
      )}
      <p data-testid="announcement" aria-live="polite" className="sr-only">
        {said.sentence}
      </p>
      {question && <ConfirmDialog question={question} onClose={() => setQuestion(null)} />}
      {motion && <motion.TableMotion store={store} root={grid} snapshot={snapshot} />}
    </main>
  )
}
