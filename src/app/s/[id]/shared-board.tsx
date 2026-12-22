'use client'

import Image from 'next/image'
import { useEffect, useState } from 'react'
import { Scoreboard } from '@/scoreboard/scoreboard'
import { type ViewerState, watchShare } from '@/share/viewer'

const CONNECTING: ViewerState = { status: 'connecting', snapshot: null, previous: null }

/** What is said where there are no standings to show (DESIGN.md, Voice and Tone). */
const NOTICES = {
  connecting: ['Connecting', 'Getting the standings.'],
  ended: ['Sharing ended', 'Ask the scorekeeper for a new link.'],
  'not-live': ['Not live', 'This link shows no Scoreboard. Ask the scorekeeper for a new link.'],
  full: ['Sharing is full', 'Try again in a few minutes.'],
}

/** The Scoreboard of the share that `id` names, as a viewer has it: nothing on it does anything. */
export function SharedBoard({ id }: { id: string }) {
  const [{ status, snapshot }, setState] = useState(CONNECTING)

  useEffect(() => {
    const viewer = watchShare(id)
    const forget = viewer.subscribe(() => setState(viewer.getState()))
    return () => {
      forget()
      viewer.close()
    }
  }, [id])

  const name = snapshot?.name
  useEffect(() => {
    if (name) document.title = `${name} | Salip`
  }, [name])

  const notice = status === 'live' || status === 'reconnecting' ? null : NOTICES[status]
  // What became of the connection, said once. The standings announce themselves.
  let said = ''
  if (status === 'reconnecting') said = 'Reconnecting.'
  else if (notice && status !== 'connecting') said = `${notice[0]}. ${notice[1]}`

  return (
    <div className="flex h-dvh flex-col">
      <h1 className="sr-only">Shared Scoreboard</h1>
      <p data-testid="connection" role="status" className="sr-only">
        {said}
      </p>
      {notice ? (
        <main className="notice">
          {/* Where the Scoreboard has its header. */}
          <p className="notice-brand">
            <Image src="/logo/salip_black.svg" alt="" width={28} height={28} className="dark:hidden" />
            <Image
              src="/logo/salip_white.svg"
              alt=""
              width={28}
              height={28}
              className="hidden dark:block"
            />
            Salip
          </p>
          <div className="notice-body">
            <h2 className="caps text-2xl">{notice[0]}</h2>
            <p className="text-lg text-muted">{notice[1]}</p>
          </div>
        </main>
      ) : (
        snapshot && <Scoreboard snapshot={snapshot} reconnecting={status === 'reconnecting'} />
      )}
    </div>
  )
}
