'use client'

import { type ComponentProps, useRef } from 'react'

/**
 * A name edited where it is shown. Every keystroke is a change; Escape puts back the name from
 * before the edit, Enter leaves the field.
 */
export function NameField({
  value,
  onRename,
  ...props
}: Omit<ComponentProps<'input'>, 'value'> & { value: string; onRename: (name: string) => void }) {
  const before = useRef(value)
  return (
    // The field's rule is drawn under it by the stylesheet, which an input cannot do for itself.
    <span className="name-field">
      <input
        type="text"
        autoComplete="off"
        enterKeyHint="done"
        spellCheck={false}
        {...props}
        value={value}
        onFocus={() => (before.current = value)}
        onChange={(event) => onRename(event.target.value)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return
          if (event.key === 'Enter') event.currentTarget.blur()
          if (event.key === 'Escape') onRename(before.current)
        }}
      />
    </span>
  )
}
