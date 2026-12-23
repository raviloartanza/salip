// What the Display panel says in each state of a share (DESIGN.md, Interface Components).
import { Copy } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { useLeaving } from '@/motion/leave'
import { formatShareId } from '@/share/id'
import type { ShareState } from '@/share/operator'
import { Button, MainButton } from '@/ui/button'
import { QrCode } from '@/ui/qr-code'

const REFUSED = {
  full: 'Sharing is full right now. Your match keeps going here; try again in a few minutes.',
  rate: 'Too many shares from this connection. Your match keeps going here; try again in an hour.',
}

export type ShareProps = {
  state: ShareState
  onStart: () => void
  onStop: () => void
  onCopy: (link: string) => void
}

export function SharePanel({ state, onStart, onStop, onCopy }: ShareProps) {
  const running = state.status === 'live' || state.status === 'reconnecting' ? state : null
  const starting = state.status === 'starting'
  const offered = state.status === 'off' || state.status === 'refused' || starting
  // Built from the address the page was opened at (docs/ARCHITECTURE.md).
  const path = running && `/s/${formatShareId(running.id)}`
  const link = path && `${location.origin}${path}`
  // The code leaves as it came, after the rest of a running share has gone.
  const code = useRef<HTMLDivElement>(null)
  const drawn = useLeaving(link, code)

  // A button that is pressed may go with what it did: the focus goes on to what comes next, without
  // scrolling the code out of a low window. A share that was running before takes no focus.
  const next = useRef<'copy' | 'start' | null>(null)
  const share = useRef<HTMLDivElement>(null)
  const copy = useRef<HTMLButtonElement>(null)
  const start = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    const target = next.current === 'copy' ? copy.current : start.current
    if (!next.current || !target || document.activeElement !== document.body) return
    next.current = null
    target.focus({ preventScroll: true })
    // What the start has brought is brought into view, as far as there is room.
    share.current?.scrollIntoView?.({ block: 'nearest' })
  }, [state.status])

  const begin = () => {
    next.current = 'copy'
    onStart()
  }
  const end = () => {
    next.current = 'start'
    onStop()
  }

  return (
    <div ref={share} className="share flex flex-col items-stretch gap-3">
      <h3 className="font-bold">Share</h3>
      {state.status === 'refused' ? (
        <p role="alert" className="text-accent-text">
          {REFUSED[state.reason]}
        </p>
      ) : (
        offered && <p>Let others watch the Scoreboard, live, on their own screens.</p>
      )}
      {running && (
        // On one line where both fit, so that all of the Display panel stays in view.
        <div className="flex flex-wrap items-center gap-2">
          <p className="share-state text-sm" data-state={state.status}>
            {state.status === 'live' ? 'Live' : 'Reconnecting'}
          </p>
          <p>
            {state.status === 'live'
              ? 'Anyone with this link can watch. Only you can edit.'
              : 'Viewers keep the last standings until this device reaches the server again.'}
          </p>
        </div>
      )}
      {state.status === 'stopping' && (
        <p>Stopping. The link dies as soon as this device reaches the server again.</p>
      )}
      {(drawn.shown || link) && (
        <div className="share-live">
          {drawn.shown && (
            <div
              ref={code}
              className="qr-block"
              data-leaving={drawn.leaving || undefined}
              aria-hidden={drawn.leaving || undefined}
            >
              <QrCode text={drawn.shown} label="QR code of the scoreboard link" />
            </div>
          )}
          {link && (
            <div className="flex flex-col items-start gap-2">
              {/* Shown without the scheme, which nobody types, and broken only before the path. */}
              <p data-testid="share-link" className="share-link">
                {location.host}
                <wbr />
                <span className="whitespace-nowrap">{path}</span>
              </p>
              <MainButton ref={copy} onClick={() => onCopy(link)}>
                <span className="flex items-center gap-2">
                  <Copy aria-hidden size={20} />
                  Copy link
                </span>
              </MainButton>
              <div className="flex flex-col items-start gap-2 border-t-2 pt-2">
                <Button onClick={end}>Stop sharing</Button>
                <p className="text-sm">Stopping ends this link for good.</p>
              </div>
            </div>
          )}
        </div>
      )}
      {offered && (
        <div className="flex flex-wrap gap-3">
          {/* The same button while it works, so that the focus stays on it. */}
          <MainButton
            ref={start}
            onClick={starting ? undefined : begin}
            aria-disabled={starting}
          >
            {starting ? 'Starting…' : 'Start sharing'}
          </MainButton>
          {starting && <Button onClick={end}>Cancel</Button>}
        </div>
      )}
    </div>
  )
}
