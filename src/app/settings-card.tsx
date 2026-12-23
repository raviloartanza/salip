'use client'

import { Switch } from '@/ui/switch'
import { ThemeChoice } from './theme-choice'

/** What this device shows, and the way to say that something is wrong. */
export function SettingsCard({
  afterRound,
  onAfterRound,
}: {
  afterRound: boolean
  onAfterRound: (on: boolean) => void
}) {
  return (
    <>
      <ThemeChoice />
      <Switch
        label="Show the Scoreboard after each round"
        checked={afterRound}
        onChange={onAfterRound}
      />
      <p>
        <a
          className="report"
          href="https://piloo.site/#contacts"
          target="_blank"
          rel="noopener noreferrer"
        >
          Report a problem<span className="sr-only">, opens beside Salip</span>
        </a>
      </p>
    </>
  )
}
