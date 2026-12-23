'use client'

import { Maximize } from 'lucide-react'
import { Button } from '@/ui/button'
import { Panel } from '@/ui/panel'
import { SharePanel, type ShareProps } from './share-panel'
import { ThemeChoice } from './theme-choice'

/** What this device shows, and who else may watch. */
export function DisplayPanel({
  shown,
  tabbed,
  onFullscreen,
  ...share
}: ShareProps & {
  shown: boolean
  tabbed: boolean
  onFullscreen: (byKeyboard: boolean) => void
}) {
  return (
    <Panel
      name="display"
      title="Display"
      shown={shown}
      tabbed={tabbed}
      className="panel-side panel-display on-ink"
    >
      <div className="panel-body edge">
        <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
          <ThemeChoice />
          <Button
            icon={<Maximize aria-hidden size={20} />}
            onClick={(event) => onFullscreen(event.detail === 0)}
            // As tall as the choice beside it, with its outline.
            className="h-12"
          >
            Fullscreen
          </Button>
        </div>
        <SharePanel {...share} />
        <p className="mt-auto">
          <a
            className="report"
            href="https://piloo.site/#contacts"
            target="_blank"
            rel="noopener noreferrer"
          >
            Report a problem<span className="sr-only">, opens beside Salip</span>
          </a>
        </p>
      </div>
    </Panel>
  )
}
