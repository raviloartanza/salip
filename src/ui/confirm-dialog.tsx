'use client'

import { useLayoutEffect, useRef } from 'react'
import { Button, MainButton } from './button'

export type Question = {
  /** What will happen and what is lost, in one sentence. */
  sentence: string
  /** The button that does it, named after the action. */
  action: string
  act: () => void
}

/** Asks before something is destroyed. The focus starts on the safe button. */
export function ConfirmDialog({ question, onClose }: { question: Question; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const keep = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const element = dialog.current!
    element.showModal()
    keep.current!.querySelector('button')!.focus()
    // Closing before the element goes gives the focus back to where it was.
    return () => element.close()
  }, [])

  return (
    <dialog ref={dialog} className="dialog" onCancel={onClose} aria-labelledby="question">
      <p id="question" className="text-lg">
        {question.sentence}
      </p>
      <div ref={keep} className="mt-6 flex flex-wrap justify-end gap-3">
        <Button onClick={onClose}>Keep</Button>
        <MainButton
          onClick={() => {
            onClose()
            question.act()
          }}
        >
          {question.action}
        </MainButton>
      </div>
    </dialog>
  )
}
