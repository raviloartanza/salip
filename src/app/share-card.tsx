// What the Share card says in each state of a share (DESIGN.md, Interface Components).
import { Copy } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { useLeaving } from '@/motion/leave'
import { formatShareId } from '@/share/id'
import type { ShareState } from '@/share/operator'
import { Button } from '@/ui/button'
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

export function ShareCard({ state, onStart, onStop, onCopy }: ShareProps) {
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
    <div ref={share} className="share">
      {state.status === 'refused' ? (
        <p role="alert" className="share-refused">
          {REFUSED[state.reason]}
        </p>
      ) : (
        offered && <p>Let others watch the Scoreboard, live, on their own screens.</p>
      )}
      {running && (
        <div className="card-row">
          <p className="share-state" data-state={state.status}>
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
            <div className="share-actions">
              {/* Shown without the scheme, which nobody types, and broken only before the path. */}
              <p data-testid="share-link" className="share-link">
                {location.host}
                <wbr />
                <span className="whitespace-nowrap">{path}</span>
              </p>
              <Button ref={copy} icon={<Copy aria-hidden size={20} />} onClick={() => onCopy(link)}>
                Copy link
              </Button>
              <Button lesser onClick={end}>
                Stop sharing
              </Button>
              <p className="card-note">Stopping ends this link for good.</p>
            </div>
          )}
        </div>
      )}
      {offered && (
        <div className="card-row">
          {/* The same button while it works, so that the focus stays on it. */}
          <Button ref={start} onClick={starting ? undefined : begin} aria-disabled={starting}>
            {starting ? 'Starting…' : 'Start sharing'}
          </Button>
          {starting && (
            <Button lesser onClick={end}>
              Cancel
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
