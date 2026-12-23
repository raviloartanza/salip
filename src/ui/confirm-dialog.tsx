'use client'

import { type MouseEvent, type ReactNode, useLayoutEffect, useRef } from 'react'
import { Button, MainButton } from './button'

export type Question = {
  /** What will happen and what is lost, in one sentence. */
  sentence: string
  /** The button that does it, named after the action. */
  action: string
  /** Told whether the button was pressed from a keyboard, for where the focus goes then. */
  act: (byKeyboard: boolean) => void
  /** What the safe button says. */
  keep?: string
  /** A second way to do it, on a plain button beside the first. */
  other?: { action: string; act: (byKeyboard: boolean) => void }
}

/**
 * Asks before something is destroyed or locked. The focus starts on the safe button. `children` are
 * buttons for what can be done first, which leave the question standing.
 */
export function ConfirmDialog({
  question,
  onClose,
  children,
}: {
  question: Question
  onClose: () => void
  children?: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const keep = useRef<HTMLButtonElement>(null)

  useLayoutEffect(() => {
    const element = dialog.current!
    element.showModal()
    keep.current!.focus()
    // Closing before the element goes gives the focus back to where it was.
    return () => element.close()
  }, [])

  // A click that no pointer made, from a key or a screen reader, counts no press.
  const answer = (act: Question['act']) => (event: MouseEvent) => {
    onClose()
    act(event.detail === 0)
  }
  const { other } = question

  return (
    <dialog ref={dialog} className="dialog on-ink" onCancel={onClose} aria-labelledby="question">
      <p id="question" className="text-lg">
        {question.sentence}
      </p>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        {/* What can be done first stands apart from the answers. */}
        {children && <div className="mr-auto">{children}</div>}
        <Button ref={keep} onClick={onClose}>
          {question.keep ?? 'Keep'}
        </Button>
        {other && <Button onClick={answer(other.act)}>{other.action}</Button>}
        <MainButton onClick={answer(question.act)}>{question.action}</MainButton>
      </div>
    </dialog>
  )
}
