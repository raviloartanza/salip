# Security — Salip

## Assets and Threats

| Asset | Who might attack | What they are after |
| --- | --- | --- |
| The host's memory, connections, and processor time, shared with other applications | Anyone on the internet: shares need no sign-in | Taking the application, or its neighbours, down |
| A live Scoreboard in front of a room | A prankster, a viewer of that share | Changing the standings, showing their own text |
| Names and totals of a live share | A curious stranger | Reading a match they were not invited to |
| The match on the operator's device | A crafted CSV file, an injected script | Destroying or leaking it |

There are no accounts, no payments, and no stored personal data to steal.

## Trust Boundaries

| Boundary | Check |
| --- | --- |
| Operator's browser to the server | The operator key must produce the share's identifier; the snapshot passes validation; limits apply before the body is parsed |
| Viewer's browser to the server | The identifier has the right form; limits apply. A viewer sends nothing else |
| Server to the viewer's browser | The snapshot is validated again before it is drawn, and drawn as text |
| A CSV file to the match | Parsed by the application's own parser, with a size limit, and accepted whole or not at all |
| `localStorage` to the application | Validated on every load |

## Authentication and Authorization

Nobody signs in. Two secrets give rights, both made of random bytes from the browser's cryptographic generator:

- The **operator key**, 32 bytes, gives the right to update and stop one share. It is sent only in the `Authorization` header and never appears in a link. The server keeps its SHA-256 hash and compares in constant time.
- The **identifier** in a scoreboard link, 10 characters of 32 (50 bits), gives the right to watch. It is short enough to type on a television. At the rate limit below, guessing any of 500 live shares would take one visitor over ten thousand years.

Requests carry no cookie, so there is no cross-site request to forge.

## Data Protection

- Names and scores stay in the operator's browser until a share starts. A share sends names, ranks, and totals, never the single rounds.
- The server keeps them in memory only, and drops them when the share ends, expires, or the process restarts.
- In transit everything is HTTPS, by the host.
- Deleting is the operator's: a new match overwrites the old one, and clearing the browser's data removes everything. Safari may remove it by itself after 7 days of use without a visit ([research/browser-limits.md](research/browser-limits.md)).
- The shared page is marked `noindex` and sends `Referrer-Policy: no-referrer`, so a scoreboard link does not leak into search results or other sites' logs.
- Cloudflare Web Analytics counts visits by the address of the page, so the address of a shared page is among them. Cloudflare carries all traffic of the application already, and only the PO reads the counts. The application itself sends it nothing: no name, no score.

## Secrets Management

The application has no secret of its own: no variable, no vendor key. The operator key lives in the `localStorage` of the operator's browser until the share ends.

## Input Validation

**Snapshot** (server and viewer): exactly the fields of the Data Model in [ARCHITECTURE.md](ARCHITECTURE.md), nothing more; player names up to 24 characters; 1 to 8 standings with unique identifiers; totals are whole numbers within 100 × 99,999; ranks from 1 to 8 or null. Control characters and characters that reverse the direction of text are removed from names.

**CSV import:** a file up to 256 KB; the first line must name the format; player, round, and score limits as in the PRD; each error is reported with its row.

**CSV export, and the same table copied as text:** a name that begins with `=`, `+`, `-`, `@`, a tab, or a line break, or with the full-width form of one of those signs, gets a leading `'`, so a spreadsheet does not run it as a formula; import takes it off again. A name that already begins with `'` and such a sign gets one more `'`, so that every name comes back as it was. Every field with a separator, a quote, or a line break is quoted, with quotes doubled. Scores are written as plain numbers.

**Output:** every name is rendered by React as text. `dangerouslySetInnerHTML` is used for one constant only, the script that runs before the first paint: it sets the theme mode and marks a browser that holds a match.

**Limits** (all in `src/relay/limits.ts`). A visitor is the address in `CF-Connecting-IP`, an IPv6 address by its first 64 bits; the application listens on this machine only, so nobody but the tunnel sets that header. The figures held in the load script: 500 shares with 2,000 streams used 370 MB.

| Limit | Value | When it is reached |
| --- | --- | --- |
| New shares per visitor | 10 per hour | `429` |
| Updates per share | 60 per minute | `429`; the browser sends the latest snapshot later |
| Size of a snapshot | 8 KB, read no further | `413` |
| Streams opened per visitor | 60 per minute | `429`; the viewer's browser tries again |
| Streams open at once per visitor | 60 | Event `full` |
| Viewers per share | 30 | Event `full` |
| Active shares | 500 | `503` |
| Open streams in total | 2,000 | Event `full` |
| Life of a share | 6 hours without a change to the snapshot | Event `ended` |
| Visitors or shares a rate limit remembers | 10,000 | The one unused longest is forgotten |
| A viewer that does not read | Dropped when 64 KB wait for it | It reconnects |

A stop counts as an update of its share. A new share counts against its visitor when it is admitted, also if its body is then refused. A limit on streams answers with an event and not with a status, because the browser hides the status of a stream from the page (PRD, FR-14).

The host adds its own protection around these (`STACK.md`, Hosting): Cloudflare in front, no open port, a sandbox, and a memory ceiling that restarts this application alone. What stays open: the processor time of one application is not capped on the host, and an attack larger than Cloudflare's free plan absorbs stops sharing. Scoring on open pages goes on in both cases.

**Content Security Policy:** `default-src 'self'; script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`. Inline scripts stay allowed because a nonce would force every page to be rendered per request, which costs the server more than it protects here: no visitor's text ever reaches the HTML the server sends.

## Dependencies

Nothing beyond the baseline. `uqr` and `gsap` run only in the browser.

## Logging and Audit

The server logs its start, unexpected errors, and once a minute, when something was refused, the number of refusals per limit. It never logs a name, a score, an identifier, an operator key, or a visitor's address. The logs are in the host's journal, readable by the PO and the agents on this machine.

## Review Checklist

- [ ] Every write to `/api/shares` checks the limits before it reads the body, and the key before it changes anything.
- [ ] A new field of the snapshot is in its validation, on the server and on the viewer's side.
- [ ] No name, score, identifier, key, or address is in a log line or an error message.
- [ ] Every stream, timer, and listener is released when its viewer leaves or its share ends.
- [ ] Names are rendered as text, in the interface, in the title of the page, and in the CSV file.
- [ ] A new limit or a changed one is in `limits.ts` and in the table above.
