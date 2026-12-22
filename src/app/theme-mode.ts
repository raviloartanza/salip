// The theme mode while the page is open (PRD, FR-22). The page itself says which one it is in: the
// head script has put a stored one on <html> (theme.ts), and every choice goes there.
import { BACKGROUND, THEME_STORAGE_KEY } from './theme'

export type ThemeMode = 'dark' | 'light' | 'system'

const CHOSEN = 'salip:theme'

const modeOf = (value: unknown): ThemeMode =>
  value === 'dark' || value === 'light' ? value : 'system'

export const shownTheme = (): ThemeMode => modeOf(document.documentElement.dataset.theme)

function apply(mode: ThemeMode) {
  const root = document.documentElement
  // The one without `media` is the stored mode's: the browser takes it before the two that follow
  // the system.
  let bars = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]:not([media])')
  if (mode === 'system') {
    delete root.dataset.theme
    bars?.remove()
  } else {
    root.dataset.theme = mode
    if (!bars) {
      bars = document.createElement('meta')
      bars.name = 'theme-color'
      document.head.prepend(bars)
    }
    bars.content = BACKGROUND[mode]
  }
  window.dispatchEvent(new Event(CHOSEN))
}

export function chooseTheme(mode: ThemeMode) {
  try {
    if (mode === 'system') localStorage.removeItem(THEME_STORAGE_KEY)
    else localStorage.setItem(THEME_STORAGE_KEY, mode)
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
