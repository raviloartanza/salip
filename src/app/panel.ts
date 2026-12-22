// Which panel an address asks for. The server's head script needs this too, so no React here.

export type Panel = 'table' | 'scoreboard'

export const SCOREBOARD_HASH = '#scoreboard'

export const panelOf = (hash: string): Panel =>
  hash === SCOREBOARD_HASH ? 'scoreboard' : 'table'
