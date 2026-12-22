'use client'

import { type RefObject, useEffect } from 'react'
import { renameMatch } from '@/match/match'
import { LIMITS } from '@/match/model'
import type { MatchStore } from '@/store/store'
import { useStoreState } from '@/store/use-store'
import { NameField } from '@/ui/name-field'

/** The match name, edited where it is shown. A first visit starts in it. */
export function MatchName({
  store,
  ref: field,
}: {
  store: MatchStore
  ref: RefObject<HTMLInputElement | null>
}) {
  const { match } = useStoreState(store)

  useEffect(() => {
    if (store.getState().fresh) field.current?.focus()
  }, [store, field])

  return (
    <NameField
      ref={field}
      aria-label="Match name"
      placeholder="Untitled match"
      maxLength={LIMITS.matchName}
      value={match.name}
      onRename={(name) => store.change((now) => renameMatch(now, name))}
      className="caps h-11 w-full truncate border border-transparent bg-transparent px-2 text-base placeholder:text-muted hover:border-line md:text-lg"
    />
  )
}
