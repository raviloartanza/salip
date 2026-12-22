'use client'

import Image from 'next/image'
import { useStore } from '@/store/use-store'
import { TablePanel } from '@/table/table-panel'
import { MatchMenu } from './match-menu'
import { MatchName } from './match-name'

/**
 * The bars and the panel. The match lives in this browser, so the server draws a first visit, which
 * takes no input until the match of this browser has taken its place.
 */
export function Application() {
  const { store, preview } = useStore()
  return (
    <div className="table-sizes flex h-dvh flex-col">
      <header className="on-surface flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surface px-4 md:h-16 md:gap-4 md:px-8 lg:px-12">
        {/* The phone's bar has no logo (DESIGN.md), and its name is for screen readers alone. */}
        <h1 className="sr-only md:not-sr-only md:flex md:shrink-0 md:items-center md:gap-3">
          <Image
            src="/logo/salip_black.svg"
            alt=""
            width={28}
            height={28}
            loading="eager"
            className="max-md:hidden dark:hidden"
          />
          <Image
            src="/logo/salip_white.svg"
            alt=""
            width={28}
            height={28}
            loading="eager"
            className="hidden md:dark:block"
          />
          <span className="font-name text-lg font-bold uppercase md:sr-only lg:not-sr-only">
            Salip
          </span>
        </h1>
        <div className="min-w-0 flex-1">
          <div className="max-w-2xl" data-preview={preview || undefined} inert={preview}>
            <MatchName store={store} />
          </div>
        </div>
        <MatchMenu store={preview ? null : store} />
      </header>
      <div
        className="flex min-h-0 flex-1 flex-col"
        data-preview={preview || undefined}
        inert={preview}
      >
        <TablePanel store={store} />
      </div>
    </div>
  )
}
