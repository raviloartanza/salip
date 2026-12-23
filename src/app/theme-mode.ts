// The theme mode while the page is open (PRD, FR-22). The page itself says which one it is in: the
// head script has put a stored dark one on <html> (theme.ts), and every choice goes there.
import { BACKGROUND, THEME_STORAGE_KEY } from './theme'

export type ThemeMode = 'dark' | 'light'

const CHOSEN = 'salip:theme'

/** Light unless dark was chosen: also for `system`, which an earlier version could store. */
const modeOf = (value: unknown): ThemeMode => (value === 'dark' ? 'dark' : 'light')

export const shownTheme = (): ThemeMode => modeOf(document.documentElement.dataset.theme)

function apply(mode: ThemeMode) {
  document.documentElement.dataset.theme = mode
  // Ours lies before the page's own, so it is the one that the browser takes.
  let bars = document.querySelector<HTMLMetaElement>('meta[name="theme-color"][data-mode]')
  if (!bars) {
    bars = document.createElement('meta')
    bars.name = 'theme-color'
    bars.dataset.mode = ''
    document.head.prepend(bars)
  }
  bars.content = BACKGROUND[mode]
  window.dispatchEvent(new Event(CHOSEN))
}

export function chooseTheme(mode: ThemeMode) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, mode)
  } catch {
    // Blocked or full: the choice lasts as long as the page.
  }
  apply(mode)
}

/** Calls `listener` at every change of the mode, and takes over what another tab chooses. */
export function followTheme(listener: () => void): () => void {
  const fromElsewhere = ({ key, newValue }: StorageEvent) => {
    if (key === THEME_STORAGE_KEY || key === null) apply(modeOf(newValue))
  }
  window.addEventListener(CHOSEN, listener)
  window.addEventListener('storage', fromElsewhere)
  return () => {
    window.removeEventListener(CHOSEN, listener)
    window.removeEventListener('storage', fromElsewhere)
  }
}
