'use client'

import { ArrowLeft, Maximize, SunMoon } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { useMotion } from '@/motion/use-motion'
import { Scoreboard } from '@/scoreboard/scoreboard'
import { type ViewerState, watchShare } from '@/share/viewer'
import { IconButton } from '@/ui/button'
import { ExitControl } from '../../exit-control'
import { useStandalone } from '../../standalone'
import { ThemeChoice, useTheme } from '../../theme-choice'
import { useFullscreen } from '../../use-fullscreen'

const CONNECTING: ViewerState = { status: 'connecting', snapshot: null, previous: null }

/** What is said where there are no standings to show (DESIGN.md, Voice and Tone). */
const NOTICES = {
  connecting: ['Connecting', 'Getting the standings.'],
  ended: ['Sharing ended', 'Ask the scorekeeper for a new link.'],
  'not-live': ['Not live', 'This link shows no Scoreboard. Ask the scorekeeper for a new link.'],
  full: ['Sharing is full', 'Try again in a few minutes.'],
}

/**
 * The Scoreboard of the share that `id` names, as a viewer has it: nothing on it changes anything.
 * The viewer chooses only how it is shown on this device.
 */
export function SharedBoard({ id }: { id: string }) {
  const [{ status, snapshot }, setState] = useState(CONNECTING)
  // Also where there is no control for it, so that another tab's choice still reaches this one.
  useTheme()
  const full = useFullscreen()
  const motion = useMotion()
  const standalone = useStandalone()
  const root = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)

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

  const entering = full.entering && !!motion

  return (
    <div
      ref={root}
      className="shared flex h-dvh flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
      data-back={(standalone && !full.on) || undefined}
      data-controls={!full.on || undefined}
    >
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
            {standalone && (
              <Link href="/" className="plain-button lifts caps flex items-center gap-2 self-start">
                <ArrowLeft aria-hidden size={20} />
                Back to Salip
              </Link>
            )}
          </div>
        </main>
      ) : (
        snapshot && (
          <div className="panels">
            <div ref={panel} className="panel" data-state={entering ? 'incoming' : 'shown'}>
              <Scoreboard snapshot={snapshot} reconnecting={status === 'reconnecting'} />
              {/* Over the header, and over the last picture's copy of it. */}
              {!full.on && (
                <>
                  {standalone && (
                    <Link
                      href="/"
                      aria-label="Back to Salip"
                      title="Back to Salip"
                      className="shared-back icon-button"
                    >
                      <ArrowLeft aria-hidden size={20} />
                    </Link>
                  )}
                  <div className="shared-controls">
                    <IconButton
                      label="Fullscreen"
                      onClick={(event) => full.enter(event.detail === 0)}
                    >
                      <Maximize aria-hidden size={20} />
                    </IconButton>
                    <IconButton label="Theme" popoverTarget="theme">
                      <SunMoon aria-hidden size={20} />
                    </IconButton>
                  </div>
                </>
              )}
            </div>
            {entering && <motion.Shutter incoming={panel} onDone={full.entered} />}
          </div>
        )
      )}
      <div id="theme" popover="auto" role="dialog" aria-label="Theme" className="menu">
        <ThemeChoice />
      </div>
      {full.on && <ExitControl root={root} onExit={full.exit} takeFocus={full.byKeyboard} />}
    </div>
  )
}
