// The window in view. The server's head script needs this too, so no React here.

export type AppWindow = 'scoreboard' | 'table'

/** In `sessionStorage`: a reload stays in the window, and a new visit opens on the Scoreboard. */
export const WINDOW_KEY = 'salip.window'

export const windowOf = (stored: string | null): AppWindow =>
  stored === 'table' ? 'table' : 'scoreboard'
