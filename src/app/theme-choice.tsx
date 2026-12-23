'use client'

import { useSyncExternalStore } from 'react'
import { chooseTheme, followTheme, shownTheme, type ThemeMode } from './theme-mode'

/** The mode the page is in, kept in step with what another tab chooses. */
export const useTheme = (): ThemeMode =>
  useSyncExternalStore(followTheme, shownTheme, () => 'system')

const MODES: [ThemeMode, string][] = [
  ['dark', 'Dark'],
  ['light', 'Light'],
  ['system', 'System'],
]

/** Three words side by side, the chosen one on the accent. */
export function ThemeChoice() {
  const mode = useTheme()
  return (
    <div role="group" aria-label="Theme">
      <p className="mb-2 font-bold">Theme</p>
      <div className="choice">
        {MODES.map(([value, name]) => (
          <button
            key={value}
            type="button"
            aria-pressed={mode === value}
            onClick={() => chooseTheme(value)}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  )
}
