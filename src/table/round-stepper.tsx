'use client'

import { Minus, Plus } from 'lucide-react'
import { useState } from 'react'
import { LIMITS } from '@/match/model'
import { useFlap } from '@/motion/flap'
import { IconButton } from '@/ui/button'

/** Minus, the number of rounds, plus. The number can be typed, and counts when the field is left. */
export function RoundStepper({
  count,
  onCount,
  disabled = false,
}: {
  count: number
  onCount: (count: number) => void
  disabled?: boolean
}) {
  const [typed, setTyped] = useState<string | null>(null)
  // The figure falls over the field, which gives way to it while a number is being typed.
  const { box, figures, falling } = useFlap<HTMLSpanElement>(String(count), {
    held: typed !== null,
    whole: true,
  })

  const commit = () => {
    setTyped(null)
    if (typed && /^\d+$/.test(typed)) onCount(Number(typed))
  }

  return (
    <fieldset disabled={disabled} className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <legend className="sr-only">Number of rounds</legend>
      <span aria-hidden className="font-bold">
        Rounds
      </span>
      <div className="stepper">
        <IconButton
          label="Fewer rounds"
          nudge="down"
          disabled={count <= 1}
          onClick={() => onCount(count - 1)}
        >
          <Minus aria-hidden size={20} />
        </IconButton>
        <span ref={box} className="stepper-figure flap" data-falling={falling || undefined}>
          <input
            aria-label="Number of rounds"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={3}
            value={typed ?? String(count)}
            data-typing={typed !== null || undefined}
            onFocus={(event) => event.currentTarget.select()}
            onMouseUp={(event) => event.preventDefault()}
            onChange={(event) => setTyped(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === 'Enter') commit()
              if (event.key === 'Escape' && typed !== null) {
                // The card stays: the key has taken the edit back.
                event.preventDefault()
                setTyped(null)
              }
            }}
          />
          {figures}
        </span>
        <IconButton
          label="More rounds"
          nudge="up"
          disabled={count >= LIMITS.rounds}
          onClick={() => onCount(count + 1)}
        >
          <Plus aria-hidden size={20} />
        </IconButton>
      </div>
    </fieldset>
  )
}
