import type { ComponentProps, CSSProperties } from 'react'
import { useFlap } from '@/motion/flap'
import { figure } from './figures'

/**
 * One score: a field, and the flap that falls over it once a new figure is confirmed. What is being
 * typed stands at once.
 */
export function ScoreCell({
  value,
  filled,
  best,
  open,
  ...field
}: ComponentProps<'input'> & {
  value: string
  filled: boolean
  best: boolean
  /** The score is being written. */
  open: boolean
  'data-player': string
  'data-round': number
}) {
  const { box, falling, figures } = useFlap<HTMLTableCellElement>(value, { held: open })
  const { long, width } = figure(value, 4)
  return (
    <td
      ref={box}
      data-col={field['data-round']}
      // Where the column stands, which the stylesheet needs for the sweep of the leader's plane.
      style={{ '--col': field['data-round'], ...width } as CSSProperties}
      data-part="score"
      data-filled={filled || undefined}
      data-best={best || undefined}
      data-empty={!value || undefined}
      data-open={open || undefined}
      data-falling={falling || undefined}
      data-long={long}
    >
      <input
        {...field}
        type="text"
        autoComplete="off"
        enterKeyHint="next"
        value={value}
        // The click that brought the focus would otherwise undo the selection.
        onMouseUp={(event) => event.preventDefault()}
      />
      {figures}
    </td>
  )
}
