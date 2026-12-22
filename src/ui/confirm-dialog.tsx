'use client'

import { type ReactNode, useLayoutEffect, useRef } from 'react'
import { Button, MainButton } from './button'

export type Question = {
  /** What will happen and what is lost, in one sentence. */
  sentence: string
  /** The button that does it, named after the action. */
  action: string
  act: () => void
  /** What the safe button says. */
  keep?: string
  /** A second way to do it, on a plain button beside the first. */
  other?: { action: string; act: () => void }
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

  const answer = (act: () => void) => () => {
    onClose()
    act()
  }
  const { other } = question

  return (
    <dialog ref={dialog} className="dialog" onCancel={onClose} aria-labelledby="question">
      <p id="question" className="text-lg">
        {question.sentence}
      </p>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        {children}
        <Button ref={keep} onClick={onClose}>
          {question.keep ?? 'Keep'}
        </Button>
        {other && <Button onClick={answer(other.act)}>{other.action}</Button>}
        <MainButton onClick={answer(question.act)}>{question.action}</MainButton>
      </div>
    </dialog>
  )
}
