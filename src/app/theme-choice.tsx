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

/** Three parts, and the chosen one is filled, as on the panel switch. */
export function ThemeChoice() {
  const mode = useTheme()
  return (
    <div role="group" aria-label="Theme">
      <p className="label mb-2 text-muted">Theme</p>
      <div className="panel-switch">
        {MODES.map(([value, name]) => (
          <button
            key={value}
            type="button"
            aria-pressed={mode === value}
            onClick={() => chooseTheme(value)}
            className={`caps ${mode === value ? '' : 'lifts'}`}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  )
}
