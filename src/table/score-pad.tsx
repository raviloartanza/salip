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
  const key = (id: PadKey, area: string, content: ReactNode = id, name?: string) => (
    <button
      type="button"
      aria-label={name}
      className="pad-key"
      style={{ gridArea: area }}
      onClick={() => onKey(id)}
    >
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
      className="score-pad on-ink shrink-0 touch-manipulation px-2 pt-2 select-none"
    >
      <div className="pad-grid">
        {key('1', 'k1')}
        {key('2', 'k2')}
        {key('3', 'k3')}
        {key('delete', 'del', <Delete aria-hidden size={20} />, 'Delete')}
        {key('4', 'k4')}
        {key('5', 'k5')}
        {key('6', 'k6')}
        {key('sign', 'sign', '±', 'Change sign')}
        {key('7', 'k7')}
        {key('8', 'k8')}
        {key('9', 'k9')}
        <button type="button" className="pad-key" style={{ gridArea: 'done' }} onClick={onDone}>
          Done
        </button>
        {key('0', 'k0')}
        <MainButton onClick={onNext} style={{ gridArea: 'next' }}>
          Next
        </MainButton>
      </div>
    </div>
  )
}
