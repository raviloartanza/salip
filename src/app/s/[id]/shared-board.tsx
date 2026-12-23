'use client'

import { ArrowLeft } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Scoreboard } from '@/scoreboard/scoreboard'
import { type ViewerState, watchShare } from '@/share/viewer'
import { Bar, BarLogo } from '@/ui/bar'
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
 * The heading of a state without standings, which rolls from the one before it. The first one of the
 * page stands still: it is what the server sends.
 */
function Heading({ text }: { text: string }) {
  const [said, setSaid] = useState({ text, before: null as string | null })
  if (said.text !== text) setSaid({ text, before: said.text })
  const arrives = said.before !== null || text !== NOTICES.connecting[0]

  return (
    <h2>
      <span key={text} className={arrives ? 'notice-arriving' : ''}>
        {text}
      </span>
      {said.before !== null && (
        <span
          aria-hidden
          className="notice-leaving"
          onAnimationEnd={() => setSaid({ text, before: null })}
        >
          {said.before}
        </span>
      )}
    </h2>
  )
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
  const standalone = useStandalone()
  // The presses of the bar, at each of which the logo turns.
  const [turns, setTurns] = useState(0)

  useEffect(() => {
    const viewer = watchShare(id)
    const forget = viewer.subscribe(() => setState(viewer.getState()))
    return () => {
      forget()
      viewer.close()
    }
  }, [id])

  const notice = status === 'live' || status === 'reconnecting' ? null : NOTICES[status]
  const reconnecting = status === 'reconnecting'
  // What became of the connection, said once. The standings announce themselves.
  let said = ''
  if (reconnecting) said = 'Reconnecting.'
  else if (notice && status !== 'connecting') said = `${notice[0]}. ${notice[1]}`

  // One button, so that the focus stays on it. A notice has it only as the way out.
  const fullscreen = (full.on || (!notice && !reconnecting)) && (
    <button
      type="button"
      className="bar-word"
      aria-label={full.on ? 'Exit fullscreen' : undefined}
      onClick={(event) => (full.on ? full.exit() : full.enter(event.detail === 0))}
    >
      {full.on ? 'Exit' : 'Fullscreen'}
    </button>
  )

  return (
    <div className="shared flex h-dvh flex-col">
      <h1 className="sr-only">Shared Scoreboard</h1>
      <p data-testid="connection" role="status" className="sr-only">
        {said}
      </p>
      {notice ? (
        <main className="notice edge pt-[env(safe-area-inset-top)]">
          {/* The one place with the name of the application in letters. */}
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
            <Heading text={notice[0]} />
            <p>{notice[1]}</p>
            {standalone && (
              <Link href="/" className="plain-button flex items-center gap-2">
                <ArrowLeft aria-hidden size={20} />
                Back to Salip
              </Link>
            )}
          </div>
        </main>
      ) : (
        snapshot && <Scoreboard snapshot={snapshot} />
      )}
      {(!notice || full.on) && (
        // While the connection is down its word stands in the bar's place, and stays.
        <Bar leaves={!reconnecting} onPress={() => setTurns(turns + 1)}>
          {reconnecting && (
            <p aria-hidden className="bar-word">
              Reconnecting
            </p>
          )}
          {fullscreen}
          {!reconnecting && <BarLogo turns={turns} />}
          {!notice && !reconnecting && (
            <button type="button" className="bar-word" popoverTarget="theme">
              Theme
            </button>
          )}
          {standalone && !notice && (
            <Link href="/" aria-label="Back to Salip" className="bar-word">
              Back
            </Link>
          )}
        </Bar>
      )}
      <div
        id="theme"
        popover="auto"
        role="dialog"
        aria-label="Theme"
        className="menu menu-above-bar on-ink"
      >
        <ThemeChoice />
      </div>
    </div>
  )
}
