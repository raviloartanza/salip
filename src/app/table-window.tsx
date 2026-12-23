import { Maximize } from 'lucide-react'
import type { MatchStore } from '@/store/store'
import { TablePanel } from '@/table/table-panel'
import { IconButton } from '@/ui/button'
import { EndControl } from './end-control'
import { MatchMenu } from './match-menu'
import { ShareControl } from './share-control'

/** Where the match is edited and the application is set, with every control there is. */
export function TableWindow({
  store,
  onNewMatch,
  onEnd,
  onExport,
  onImport,
  onFullscreen,
}: {
  store: MatchStore
  /** Each asks, where something is lost, and then does it. */
  onNewMatch: () => void
  onEnd: () => void
  onExport: () => void
  /** Opens the file chooser. */
  onImport: () => void
  onFullscreen: (byKeyboard: boolean) => void
}) {
  return (
    <>
      <header
        data-panel
        className="edge flex shrink-0 flex-wrap items-center gap-x-1 border-b-2 pt-[env(safe-area-inset-top)] md:gap-x-4"
      >
        <h2 className="title mr-auto py-5">Table</h2>
        <ShareControl store={store} />
        <MatchMenu
          store={store}
          onNewMatch={onNewMatch}
          onExport={onExport}
          onImport={onImport}
          onFullscreen={onFullscreen}
        />
        <IconButton
          label="Fullscreen"
          onClick={(event) => onFullscreen(event.detail === 0)}
          className="max-md:hidden"
        >
          <Maximize aria-hidden size={20} />
        </IconButton>
        <EndControl store={store} onEnd={onEnd} className="shrink-0" />
      </header>
      <TablePanel store={store} onNewMatch={onNewMatch} />
    </>
  )
}
