// Serves the production build as the host does: the standalone server, with the static files and
// `public/` beside it. The end-to-end and performance tests run against it.
import { cp } from 'node:fs/promises'

const root = new URL('../', import.meta.url)
await cp(new URL('.next/static', root), new URL('.next/standalone/.next/static', root), {
  recursive: true,
})
await cp(new URL('public', root), new URL('.next/standalone/public', root), { recursive: true })

process.env.PORT ??= '3210'
process.env.HOSTNAME = '127.0.0.1'
await import(new URL('.next/standalone/server.js', root).href)
