import { Delete } from 'lucide-react'
import type { FocusEventHandler, ReactNode } from 'react'
import { MainButton } from '@/ui/button'
import type { PadKey } from './pad'

/** The keys for a touch screen, where the system keyboard has no minus sign. */
export function ScorePad({
  onKey,
  onNext,
  onDone,
  onBlur,
}: {
  onKey: (key: PadKey) => void
  onNext: () => void
  onDone: () => void
  onBlur: FocusEventHandler
}) {
  const key = (id: PadKey, content: ReactNode = id, name?: string, className = '') => (
    <button type="button" aria-label={name} className={`pad-key ${className}`} onClick={() => onKey(id)}>
      {content}
    </button>
  )
  return (
    <div
      role="group"
      aria-label="Score pad"
      data-score-pad
      // A tap must never take the focus from the score being written.
      onPointerDown={(event) => event.preventDefault()}
      onMouseDown={(event) => event.preventDefault()}
      onBlur={onBlur}
      className="shrink-0 touch-manipulation border-t border-line bg-surface p-2 select-none md:pb-[max(0.5rem,env(safe-area-inset-bottom))]"
    >
      <div className="mx-auto grid max-w-xl grid-cols-[repeat(3,1fr)_1.5fr] gap-1.5">
        {key('1')}
        {key('2')}
        {key('3')}
        {key('delete', <Delete aria-hidden size={20} />, 'Delete')}
        {key('4')}
        {key('5')}
        {key('6')}
        {key('sign', '±', 'Change sign')}
        {key('7')}
        {key('8')}
        {key('9')}
        <button type="button" className="pad-key caps" onClick={onDone}>
          Done
        </button>
        {key('0', '0', undefined, 'col-span-3')}
        <MainButton className="pad-next" onClick={onNext}>
          Next
        </MainButton>
      </div>
    </div>
  )
}
