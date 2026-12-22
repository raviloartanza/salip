// What the share panel says in each state of a share (DESIGN.md, Interface Components).
import { Copy } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { formatShareId } from '@/share/id'
import type { ShareState } from '@/share/operator'
import { Button, MainButton } from '@/ui/button'
import { QrCode } from '@/ui/qr-code'

const REFUSED = {
  full: 'Sharing is full right now. Your match keeps going here; try again in a few minutes.',
  rate: 'Too many shares from this connection. Your match keeps going here; try again in an hour.',
}

type Actions = {
  onStart: () => void
  onStop: () => void
  onCopy: (link: string) => void
}

export function SharePanel({ state, onStart, onStop, onCopy }: Actions & { state: ShareState }) {
  switch (state.status) {
    case 'off':
    case 'starting':
    case 'refused': {
      const starting = state.status === 'starting'
      return (
        <>
          {state.status === 'refused' ? (
            <p role="alert" className="text-action-text">
              {REFUSED[state.reason]}
            </p>
          ) : (
            <p>Let others watch the Scoreboard, live, on their own screens.</p>
          )}
          <div className="flex flex-wrap gap-3">
            {/* The same button while it works, so that the focus stays on it. */}
            <MainButton onClick={starting ? undefined : onStart} aria-disabled={starting}>
              {starting ? 'Starting…' : 'Start sharing'}
            </MainButton>
            {starting && <Button onClick={onStop}>Cancel</Button>}
          </div>
        </>
      )
    }
    case 'stopping':
      return (
        <p role="status">Stopping. The link dies as soon as this device reaches the server again.</p>
      )
    case 'live':
    case 'reconnecting':
      return <Running {...state} onStop={onStop} onCopy={onCopy} />
  }
}

function Running({
  status,
  id,
  onStop,
  onCopy,
}: {
  status: 'live' | 'reconnecting'
  id: string
  onStop: () => void
  onCopy: (link: string) => void
}) {
  // Built from the address the page was opened at (docs/ARCHITECTURE.md).
  const path = `/s/${formatShareId(id)}`
  const link = `${location.origin}${path}`
  const live = status === 'live'
  const copy = useRef<HTMLButtonElement>(null)
  // The button that started the share has gone: the focus goes on to what comes next, without
  // scrolling the code out of a low window.
  useEffect(() => copy.current?.focus({ preventScroll: true }), [])
  return (
    <>
      <div role="status" className="flex flex-col items-start gap-2">
        <p className="share-state label" data-state={status}>
          {live ? 'Live' : 'Reconnecting'}
        </p>
        <p>
          {live
            ? 'Anyone with this link can watch. Only you can edit.'
            : 'Viewers keep the last standings until this device reaches the server again.'}
        </p>
      </div>
      <QrCode text={link} label="QR code of the scoreboard link" />
      {/* Shown without the scheme, which nobody types, and broken only before the path. */}
      <p data-testid="share-link" className="share-link">
        {location.host}
        <wbr />
        <span className="whitespace-nowrap">{path}</span>
      </p>
      <MainButton ref={copy} onClick={() => onCopy(link)} className="self-start">
        <span className="flex items-center gap-2">
          <Copy aria-hidden size={20} />
          Copy link
        </span>
      </MainButton>
      <div className="flex flex-col items-start gap-2 border-t border-line pt-4">
        <Button onClick={onStop}>Stop sharing</Button>
        <p className="text-sm text-muted">Stopping ends this link for good.</p>
      </div>
    </>
  )
}
