// One share (docs/ARCHITECTURE.md, API Contracts). Thin: the relay checks and decides, and this maps
// what it says to a status.
import { readSnapshot } from '@/relay/body'
import { type RelayError, theRelay } from '@/relay/relay'
import { visitorOf } from '@/relay/visitor'

type Context = { params: Promise<{ id: string }> }

const STATUS: Record<RelayError, number> = {
  invalid: 400,
  key: 401,
  size: 413,
  rate: 429,
  full: 503,
}

const failure = (error: RelayError) => Response.json({ error }, { status: STATUS[error] })
const done = (status: 201 | 204) => new Response(null, { status })

export async function PUT(request: Request, { params }: Context) {
  const { id } = await params
  const result = await theRelay().put(
    id,
    request.headers.get('authorization'),
    visitorOf(request.headers),
    () => readSnapshot(request),
  )
  return result.ok ? done(result.created ? 201 : 204) : failure(result.error)
}

export async function DELETE(request: Request, { params }: Context) {
  const { id } = await params
  const result = theRelay().remove(id, request.headers.get('authorization'))
  return result.ok ? done(204) : failure(result.error)
}

export async function GET(request: Request, { params }: Context) {
  const { id } = await params
  const result = theRelay().watch(id, visitorOf(request.headers), request.signal)
  if (!result.ok) return failure(result.error)
  return new Response(result.stream, {
    // `no-transform` keeps Caddy, and the compression of Next.js, from holding events back.
    headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform' },
  })
}
