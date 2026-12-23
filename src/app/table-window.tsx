'use client'

import type { MatchStore } from '@/store/store'
import { MatchPanel } from '@/table/match-panel'
import { TablePanel } from '@/table/table-panel'
import type { Said } from '@/ui/message'
import type { PanelName } from '@/ui/panel'
import { Tabs } from '@/ui/tabs'
import { DisplayPanel } from './display-panel'
import { exportNote } from './export-note'
import { useShare, useShareNews } from './use-share'
import { useTabbed } from './use-tabbed'

/**
 * Where the match is edited and the application is set, with every control there is: three panels,
 * all in view on a laptop, and one at a time under tabs where the screen is narrower.
 */
export function TableWindow({
  store,
  panel,
  onPanel,
  onNewMatch,
  onEnd,
  onReopen,
  onExport,
  onImport,
  onFullscreen,
  say,
}: {
  store: MatchStore
  /** The one that is open where there are tabs. */
  panel: PanelName
  onPanel: (panel: PanelName) => void
  /** Each of these two asks, where something is lost, and then does it. */
  onNewMatch: () => void
  onEnd: () => void
  onReopen: () => void
  onExport: () => void
  /** Opens the file chooser. */
  onImport: () => void
  onFullscreen: (byKeyboard: boolean) => void
  say: (said: Said) => void
}) {
  const tabbed = useTabbed()
  const share = useShare(store)
  const news = useShareNews(share.state)

  const open = (next: PanelName) => {
    // A score left behind settles, also where a press gives a tab no focus, as on an iPhone.
    const focused = document.activeElement
    if (document.getElementById(`panel-${panel}`)?.contains(focused)) {
      ;(focused as HTMLElement).blur()
    }
    onPanel(next)
  }

  async function copy(link: string) {
    try {
      await navigator.clipboard.writeText(link)
      say({ text: 'Link copied.' })
    } catch {
      say({ text: 'The link could not be copied. Select it and copy it by hand.', failed: true })
    }
  }

  return (
    <>
      {tabbed && (
        <Tabs
          label="Panels"
          selected={panel}
          onSelect={open}
          tabs={[
            { name: 'table', label: 'Table' },
            { name: 'match', label: 'Match' },
            { name: 'display', label: 'Display', note: news.note, hollow: news.hollow },
          ]}
        />
      )}
      <main className="panels">
        <TablePanel store={store} shown={panel === 'table'} tabbed={tabbed} />
        {/* One column beside the Table on a laptop, and no box of its own below it. */}
        <div className="side">
          <MatchPanel
            store={store}
            shown={panel === 'match'}
            tabbed={tabbed}
            onNewMatch={onNewMatch}
            onEnd={onEnd}
            onReopen={onReopen}
            onExport={onExport}
            onImport={onImport}
            exportNote={exportNote()}
          />
          <DisplayPanel
            shown={panel === 'display'}
            tabbed={tabbed}
            onFullscreen={onFullscreen}
            state={share.state}
            onStart={share.start}
            onStop={share.stop}
            onCopy={copy}
          />
        </div>
      </main>
      {/* Outside the panels: it is heard with its panel out of view. */}
      <p data-testid="share-announcement" role="status" className="sr-only">
        {news.words}
      </p>
    </>
  )
}
