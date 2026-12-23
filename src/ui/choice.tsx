'use client'

import { type CSSProperties, useId, useRef } from 'react'
import { useSlide } from '@/motion/drag'
import { useFadeOnChange } from '@/motion/fade'

/**
 * Words side by side; the chosen one on the accent, which slides to the choice and can be dragged
 * there.
 */
export function Choice<Value extends string>({
  legend,
  options,
  value,
  onChoose,
  disabled = false,
}: {
  legend: string
  options: [Value, string][]
  value: Value
  onChoose: (value: Value) => void
  disabled?: boolean
}) {
  const id = useId()
  const chosen = options.findIndex(([option]) => option === value)
  const mark = useRef<HTMLSpanElement>(null)
  useFadeOnChange(mark, value)
  const slider = useRef<HTMLDivElement>(null)
  const slide = useSlide(slider, mark, chosen, options.length, (place) =>
    onChoose(options[place][0]),
  )
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-2 font-bold">{legend}</legend>
      <div
        ref={slider}
        className="slider choice"
        style={{ '--n': options.length, '--i': chosen } as CSSProperties}
        {...slide}
      >
        <span aria-hidden ref={mark} className="slider-mark">
          <span className="slider-knockout">
            {options.map(([option, name]) => (
              <span
                key={option}
                className="slider-word"
                data-ch={name}
                data-current={option === value || undefined}
              />
            ))}
          </span>
        </span>
        {options.map(([option, name]) => (
          <label
            key={option}
            htmlFor={`${id}-${option}`}
            className="slider-word"
            data-current={option === value || undefined}
          >
            {/* Over the word and the block, so that a press anywhere on the option is its own. */}
            <input
              id={`${id}-${option}`}
              type="radio"
              name={id}
              checked={option === value}
              onChange={() => onChoose(option)}
            />
            {name}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
