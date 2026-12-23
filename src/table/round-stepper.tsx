'use client'

import { Minus, Plus } from 'lucide-react'
import { useState } from 'react'
import { LIMITS } from '@/match/model'
import { IconButton } from '@/ui/button'

/** Minus, the number of rounds, plus. The number can be typed, and counts when the field is left. */
export function RoundStepper({
  count,
  onCount,
}: {
  count: number
  onCount: (count: number) => void
}) {
  const [typed, setTyped] = useState<string | null>(null)

  const commit = () => {
    setTyped(null)
    if (typed && /^\d+$/.test(typed)) onCount(Number(typed))
  }

  return (
    <div className="flex items-center gap-3">
      <span aria-hidden className="font-bold">
        Rounds
      </span>
      <div className="flex border-2">
        <IconButton label="Fewer rounds" disabled={count <= 1} onClick={() => onCount(count - 1)}>
          <Minus aria-hidden size={20} />
        </IconButton>
        <input
          aria-label="Number of rounds"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={3}
          value={typed ?? String(count)}
          onFocus={(event) => event.currentTarget.select()}
          onMouseUp={(event) => event.preventDefault()}
          onChange={(event) => setTyped(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commit()
            if (event.key === 'Escape') setTyped(null)
          }}
          className="w-14 border-x-2 bg-transparent text-center text-lg font-medium tabular-nums focus-visible:-outline-offset-3"
        />
        <IconButton
          label="More rounds"
          disabled={count >= LIMITS.rounds}
          onClick={() => onCount(count + 1)}
        >
          <Plus aria-hidden size={20} />
        </IconButton>
      </div>
    </div>
  )
}
