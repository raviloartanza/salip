'use client'

import { useSyncExternalStore } from 'react'
import { Choice } from '@/ui/choice'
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
  return <Choice legend="Theme" options={MODES} value={mode} onChoose={chooseTheme} />
}
