# Live updates through the host's path

Question: can a route handler push updates to browsers through Cloudflare (free plan), Cloudflare Tunnel, and Caddy? Read on 22 December 2026.

| Finding | Source |
| --- | --- |
| Next.js route handlers stream a `ReadableStream` passed to `Response`. The page on route handlers does not mention WebSockets | https://nextjs.org/docs/app/api-reference/file-conventions/route |
| Caddy's `reverse_proxy` flushes a response of type `text/event-stream` immediately | https://caddyserver.com/docs/caddyfile/directives/reverse_proxy |
| Caddy's `encode` matches `text/*` by default, event streams included, and leaves a response alone whose `Cache-Control` holds `no-transform` | https://caddyserver.com/docs/caddyfile/directives/encode and https://github.com/caddyserver/caddy/blob/master/modules/caddyhttp/encode/encode.go |
| `cloudflared` lists `text/event-stream` among the content types it flushes | https://github.com/cloudflare/cloudflared/blob/master/connection/connection.go |
| Cloudflare ends a proxied response after 125 seconds without data (error 524); only Enterprise zones can change that | https://developers.cloudflare.com/fundamentals/reference/connection-limits/ and https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-524/ |

Not confirmed by a source, so checked at staging: that Cloudflare's edge passes each event on without holding it back, and that a comment line sent in time keeps the stream open past 125 seconds.
