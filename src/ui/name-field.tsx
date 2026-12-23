'use client'

import { type ComponentProps, useRef, useState } from 'react'

/**
 * A name edited where it is shown. Every keystroke is a change; Escape puts back the name from
 * before the edit, Enter leaves the field.
 */
export function NameField({
  value,
  onRename,
  onBlur,
  ...props
}: Omit<ComponentProps<'input'>, 'value'> & { value: string; onRename: (name: string) => void }) {
  const before = useRef(value)
  // Until the name is left, Ctrl with Z is the browser's own, over what was typed here.
  const [typing, setTyping] = useState(false)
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
        data-typing={typing || undefined}
        onFocus={() => (before.current = value)}
        onBlur={(event) => {
          setTyping(false)
          onBlur?.(event)
        }}
        onChange={(event) => {
          setTyping(true)
          onRename(event.target.value)
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return
          if (event.key === 'Enter') event.currentTarget.blur()
          if (event.key === 'Escape') {
            setTyping(false)
            onRename(before.current)
          }
        }}
      />
    </span>
  )
}
