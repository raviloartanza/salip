'use client'

import { type RefObject, useState } from 'react'

/**
 * The last row of the board: whoever types a name there and confirms has a new player, and the
 * next empty row is ready.
 */
export function AddRow({
  field,
  rounds,
  filled,
  onAdd,
}: {
  field: RefObject<HTMLInputElement | null>
  rounds: number
  /** The round being filled, whose plane runs down to this row. */
  filled: number | null
  onAdd: (name: string) => void
}) {
  const [name, setName] = useState('')

  const confirm = () => {
    if (!name.trim()) return
    setName('')
    onAdd(name)
  }

  return (
    <tr data-add>
      <td data-part="rank" />
      <td data-part="name">
        <div className="name">
          <span className="name-field">
            <input
              ref={field}
              type="text"
              aria-label="Add player"
              placeholder="Add player"
              autoComplete="off"
              enterKeyHint="done"
              spellCheck={false}
              maxLength={24}
              value={name}
              data-typing={name ? true : undefined}
              onChange={(event) => setName(event.target.value)}
              onBlur={confirm}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) return
                if (event.key === 'Enter') confirm()
                if (event.key === 'Escape' && name) {
                  event.preventDefault()
                  setName('')
                }
              }}
            />
          </span>
        </div>
      </td>
      {Array.from({ length: rounds }, (_, index) => (
        <td
          key={index}
          data-col={index + 1}
          data-part="score"
          data-filled={index + 1 === filled || undefined}
        />
      ))}
      <td data-part="total" data-col="total" />
    </tr>
  )
}
