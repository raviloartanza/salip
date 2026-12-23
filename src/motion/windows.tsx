'use client'

// Change of window (DESIGN.md, Effects): the standing blocks lie down and become their players'
// rows, and on the way back the rows stand up (morph.ts). Here is when it is built, what sets its
// time, and when it is over.
import { type RefObject, useLayoutEffect, useRef } from 'react'
import { drawMorph, type Morph } from './morph'
import { type Board, boardOf, standingsOf } from './pictures'
import { tokens } from './tokens'

export type To = 'scoreboard' | 'table'

/** Where a hand holds a change that it drags: how much of the way it has come, from 0 to 1. */
export type Hand = { at: number; moved?: () => void }

/**
 * Plays one change in `windows`. Made towards `to`; asked back, it runs the other way from where it
 * is, and held, it stands where the hand puts it.
 */
export function WindowMotion({
  windowsRef,
  to,
  held,
  handRef,
  board,
  onDone,
}: {
  windowsRef: RefObject<HTMLElement | null>
  to: To
  held: boolean
  handRef: RefObject<Hand>
  /** The board as it was drawn before what brought this change, where that redraws it. */
  board?: Board | null
  onDone: () => void
}) {
  const done = useRef(onDone)
  useLayoutEffect(() => void (done.current = onDone))
  /** What it was made towards, and where the picture of the board was taken. */
  const first = useRef({ to, board })
  const now = useRef({ to, held })
  const apply = useRef(() => {})

  useLayoutEffect(() => {
    const root = windowsRef.current!
    const holding = handRef.current
    // The window that comes is laid out, and is not seen until the stage stands over both.
    root.dataset.morph = 'preparing'
    let morph: Morph | null = null
    let stage: HTMLElement | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    let frame = 0
    let live = true
    /** Once what has been asked of the page is on the screen, or laid out to go there. */
    const later = (task: () => void) =>
      void (frame = requestAnimationFrame(() => (timer = setTimeout(task))))
    const end = () => done.current()

    apply.current = () => {
      if (!morph) return
      if (now.current.held) return morph.seek(morph.timeAt(holding.at))
      const forwards = now.current.to === first.current.to
      // At the end it is asked for there is nothing to run.
      if (forwards ? morph.time() >= morph.duration : morph.time() <= 0) return end()
      morph.play(forwards)
    }
    holding.moved = () => apply.current()

    const build = () => {
      const standings = standingsOf(root)
      const lying = first.current.board ?? boardOf(root)
      if (!standings?.sides.size || !lying) return end()
      stage = root.appendChild(document.createElement('div'))
      stage.className = 'morph'
      stage.setAttribute('aria-hidden', 'true')
      stage.inert = true
      const finish = drawMorph({
        stage,
        windows: root,
        standings,
        board: lying,
        lying: first.current.to === 'table',
        tokens: tokens(),
      })
      const start = () => {
        morph = finish()
        morph.whenDone(end)
        root.dataset.morph = 'playing'
        apply.current()
      }
      if (first.current.board) start()
      else later(start)
    }
    // A board that was redrawn as this began is covered before it is painted: by the end of this
    // turn the Scoreboard has drawn what it stands over it with. Otherwise it is once the press has
    // been answered on the screen, and all that comes with it is laid out.
    if (first.current.board) queueMicrotask(() => live && build())
    else later(build)

    // Drawn for this size and this tab, and for what is on it: a press or a key that is not the
    // toggle's takes it to its end.
    const hidden = () => document.visibilityState !== 'visible' && end()
    const used = (event: Event) => {
      if (!now.current.held && !(event.target as Element).closest?.('.dock')) end()
    }
    window.addEventListener('resize', end)
    window.addEventListener('pointerdown', used, true)
    window.addEventListener('keydown', used, true)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      live = false
      cancelAnimationFrame(frame)
      clearTimeout(timer)
      window.removeEventListener('resize', end)
      window.removeEventListener('pointerdown', used, true)
      window.removeEventListener('keydown', used, true)
      document.removeEventListener('visibilitychange', hidden)
      delete holding.moved
      morph?.remove()
      stage?.remove()
      delete root.dataset.morph
    }
  }, [windowsRef, handRef])

  useLayoutEffect(() => {
    now.current = { to, held }
    apply.current()
  }, [to, held])

  return null
}
