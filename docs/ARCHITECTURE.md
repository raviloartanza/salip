# Architecture — Salip

The operator's browser holds the match and does all the scoring. The server serves the pages and, while a match is shared, relays its standings from memory to the viewers. Nothing is stored on it.

## Technology Stack

| Layer | Technology | Reason |
| --- | --- | --- |
| Language, framework, styling, tests, checks, CI, hosting | As in the workspace's `STACK.md` | Workspace standard |
| Match storage | `localStorage` in the operator's browser | FR-20 without an account or a database. A match of 8 players and 100 rounds is a few kilobytes, so the simplest browser store is enough. The PO chose it over a database with permanent links (would hold people's data and depend on a vendor's quota) and over accounts (a sign-up before the first score) |
| Live updates to viewers | Server-Sent Events from a Next.js route handler | FR-11 needs one direction only, server to viewer; the browser reconnects by itself; route handlers stream natively, while a WebSocket would need a server of its own beside Next.js. Facts and sources: [research/live-updates.md](research/live-updates.md) |
| Share state | A map in the memory of the one Node process | A share is worth keeping only while its match is on, and the operator's browser can restore it (Data Flow). An outside store would add a vendor and keep people's names. It holds because the host runs one process per address |
| QR code | `uqr` | FR-11. MIT, no dependencies, returns the matrix that the interface draws as SVG. Runs in the browser, so no link is sent to a QR service |
| Animation engine | GSAP with its Flip plugin, and `@gsap/react` | The effects of `DESIGN.md` that are one sequence across many elements: the overtake, the leader takeover, the row settle, and the finale, with CustomEase for the curves. Flip moves the board's rows between two layouts and returns a timeline that fits into such a sequence; the overtake plays on a stage of its own, where one timeline drives each player's place, size, and letters. Within the row settle the sweep needs no library: each row that got a score carries a copy of itself on the accent, in a window that the stylesheet moves. Motion animates each component on its own state, which makes one sequence across all players harder to hold together. The states of the components, the flaps, and the forms of the cursor are CSS. The block rise is CSS keyframes that hand over to the plain words by `translate`, without a script. The change of window uses the Web Animations API, whose time a drag of the toggle sets. Its script comes in the same chunk as GSAP, so a press before that chunk has arrived changes the window with no motion. So the first view and the toggle wait for no library. GSAP loads after the first paint, when the browser is idle |
| Cursor, and the drag of the toggle | Pointer events; the cursor is one element moved by a transform at each `pointermove`, its two forms in CSS | FR-10, FR-26. The browser alone is enough. The system cursor is hidden only while this one runs |
| Component tests | Testing Library on jsdom, for development only | Vitest brings no DOM, and the settle moment, the score pad, and the empty state are tested as components |
| Icons | Inline SVG in `src/ui`, no package | The icons of `DESIGN.md` are drawn for Salip, few, and without curves, so a set would add a dependency and nothing else |
| Icon generator | `sharp`, for development only | Draws the icon set from the logo files; Next.js already ships it |
| Typefaces | Archivo (variable, with its width axis), and Antonio for the name, through `next/font/google` | `DESIGN.md`, Typography. Self-hosted at build time, so no visitor's address reaches Google |

No service worker: the application needs a connection to open (PRD, Non-Goals). No environment variables: the scoreboard link is built from the address the page was opened at.

## Components

```
 Operator's browser                      Server (one Node process)             Viewer's browser
┌──────────────────────────────┐        ┌───────────────────────────┐        ┌────────────────────┐
│ match   pure scoring rules   │        │ routes  /api/shares/[id]  │  SSE   │ page /s/[id]       │
│ store   match in localStorage│  PUT   │ relay   shares in memory, │ ─────► │ share   listens    │
│ table   editing window       │ ─────► │         limits, expiry    │        │ scoreboard  draws  │
│ scoreboard  viewing window   │ DELETE │                           │        └────────────────────┘
│ share   sends snapshots      │        └───────────────────────────┘
│ csv     export and import    │
└──────────────────────────────┘
```

| Part | Responsible for | Must not |
| --- | --- | --- |
| `match` | The types of the Data Model, every change to a match, totals, ranks, standings, distances, the best scores of a round, and the snapshot a share sends. Pure functions | Touch the DOM, storage, time, or the network |
| `store` | The one current match: applies the changes of `match`, keeps the matches before the last changes in memory for Undo, saves each change to `localStorage`, tells the interface, and follows a change made in another tab over a `BroadcastChannel` named `salip.match` (a settle stores nothing, so the `storage` event could not say that one happened) | Hold scoring rules |
| `csv` | Match to CSV text, CSV text to a match or to a list of errors with row numbers | Touch the store |
| `table` | The Table window with its board and its bar, the score pad, and the moment a settle happens | Compute a total, a rank, a distance, or the best score of a round |
| `scoreboard` | The Scoreboard window. It draws a snapshot and nothing else, so the operator's window and the shared page are the same component | Read the store or the network |
| `motion` | The effects of `DESIGN.md`, and the cursor | Decide what changed: it is given the snapshots before and after |
| `share` | In the browser: starting, updating, and stopping a share, and listening as a viewer | Know about the interface |
| `relay` | On the server: the shares in memory, their limits, and their expiry | Import anything from the browser parts except the snapshot's type and its validation |

The page is prerendered as a first visit, on the Scoreboard, drawn from a store that keeps nothing. It takes no input until the match of this browser has taken its place, and a script in the head hides it when a match is already stored, so that it never flashes before that match. The largest paint of a first visit therefore does not wait for JavaScript. The names and totals arrive by movement, which the browser does not count as a paint: the largest paint that `test:perf` reads is the first view without them. They have to be in sight within the same 2.5 s, and a change to the block rise is measured for that separately, with Lighthouse's applied phone throttling. The first view is measured and fitted in turns after its first paint, while its names and totals are still out of sight, so that no task holds back a tap; under reduced motion, where they are in sight from the first frame, it is fitted before that paint.

## Data Model

```ts
type Match = {
  version: 1
  winRule: 'highest' | 'lowest'
  status: 'live' | 'ended'
  roundCount: number            // 1..100
  players: Player[]             // in the order they were added, 1..8
}
type Player = { id: string; name: string; scores: (number | null)[] }  // one entry per round, null = empty

type Snapshot = {               // what the Scoreboard draws, and all that a share sends
  version: 1
  status: 'live' | 'ended'
  standings: { id: string; name: string; total: number; rank: number | null }[]   // in rank order
}
```

- A snapshot is taken at a settle, a rename, a change of players, rounds, or win rule, and when the match ends or reopens.
- The names in a snapshot are the ones shown: an unnamed player reads "Player N".
- `rank` is null for everyone until the match holds a score.
- Scores typed since the last settle are already saved in the match, but not in the snapshot, so a page closed in the middle of a round loses nothing and settles when it opens again.
- Undo is a list of whole matches, the newest 50, in memory only: a match is small, and a reload starts with an empty list. An undone change is a change like any other, so it takes a snapshot and reaches the viewers. A change that arrives from another tab empties the list.
- `localStorage` keys: `salip.match`, `salip.theme` (`light` or `dark`; any other value counts as light), `salip.after-round` (whether the Scoreboard follows a completed round), and `salip.share`, which holds the running share: the operator key, its identifier, the last snapshot given to the share, when that last changed, and whether a stop is still on its way to the server. A stored match that fails validation is set aside under `salip.match.broken` and a new one starts, so a bad value never blocks the page. The window in view is kept in `sessionStorage` under `salip.window`, for a reload.

On the server a share is `{ id, keyHash, snapshot, changedAt, viewers }`.

## Data Flow

**Settle.** The cursor leaves a round. `table` tells `store`, which takes a new snapshot from `match`. Both windows receive the snapshots before and after, React draws the new order, and `motion` plays the way from one to the other. When a share is live, `share` sends the new snapshot.

**Start a share.** The browser makes an operator key of 32 random bytes and derives the share's identifier from it: the first 10 characters of the SHA-256 hash of the key, written with 32 lower-case letters and digits that cannot be mistaken for one another, shown in the link as two groups of five. It sends the first snapshot with `PUT`. The server derives the identifier from the key again, and creates the share only when both match.

**Update.** Each new snapshot is a `PUT`. One request runs at a time; when several snapshots wait, only the latest is sent. While the page is visible the operator's browser also repeats the current snapshot every 60 seconds and whenever the page becomes visible again. An unknown identifier with the right key creates the share anew, so a restart of the server is repaired by the next `PUT` and the link stays the same. Only the holder of the key can do that. The operator's browser ends the share itself after 6 hours without a change, because this repetition would otherwise create an expired share anew.

**Watch.** The viewer's page opens the event stream, gets the current snapshot at once, then every new one. `EventSource` hides status codes from the page, so the stream itself says when a link is not live or a share is full. After a drop the browser reconnects; a link that was live and is now unknown is retried for 2 minutes, because the operator's next `PUT` may bring it back, and then shown as not live. A viewer who had the standings and is told `full` retries for the same 2 minutes, because its own dropped connection may still hold a place. A link typed with or without its hyphen, in either case, works: `next.config.ts` rewrites `/S/<id>` to `/s/<id>`, and the identifier is normalised.

**Stop.** `DELETE` removes the share and sends `ended` to every viewer. The browser forgets the operator key, so the link cannot come back. A stop that does not reach the server is kept and sent again, also after a reload.

**End, reopen, new match.** The change runs once the press has been painted, after its card has closed: each redraws a whole board, which on a phone takes longer than a press may go unanswered.

**CSV.** The file is UTF-8 with a byte order mark, so spreadsheets read names correctly:

```
Salip match,1
Win rule,Highest wins
Status,Live

Rank,Player,Round 1,Round 2,Total
1,Dina,25,20,45
2,Raka,10,20,30
```

The file is named `salip-<date>.csv`. "Copy as text" puts the same table on the clipboard with tabs between its cells, so it pastes into the cells of a spreadsheet, and a file made from it can be imported. The separator on export is a comma, or a semicolon when the browser's locale writes decimals with a comma, because a spreadsheet in such a locale expects it. Import accepts comma, semicolon, and tab, and also a file whose empty line is filled with separators. It reads UTF-8, UTF-16 with a byte order mark, and Windows-1252, which spreadsheets save in. Rank and Total are for the reader: import ignores them and computes both again. Rows become the order in which players were added. The safety rules for names are in [SECURITY.md](SECURITY.md) (Input Validation).

## API Contracts

One resource, `/api/shares/[id]`. The operator key travels as `Authorization: Bearer <key>`. Errors are JSON, `{ "error": "<code>" }`. Limits and their values are in [SECURITY.md](SECURITY.md).

The operator key is written as 64 lower-case hex digits. The identifier is the first 50 bits of the SHA-256 hash of the 32 key bytes, in the alphabet `0123456789abcdefghjkmnpqrstvwxyz`. The API path takes it without the hyphen.

| Method | Input | Output | Errors |
| --- | --- | --- | --- |
| `PUT` | Operator key, a snapshot as JSON | `201` when the share was created, `204` when updated | `400 invalid`, `401 key`, `413 size`, `429 rate`, `503 full` |
| `DELETE` | Operator key | `204`, also when the share is already gone | `401 key`, `429 rate` |
| `GET` | None | `200`, `text/event-stream`, `Cache-Control: no-cache, no-transform` | `429 rate` |

Events of the stream:

| Event | Data | Then |
| --- | --- | --- |
| `snapshot` | The current snapshot, whole | The stream stays open |
| `ended` | None: the operator stopped the share, or it expired | The server closes it |
| `unknown` | None: no such share | The server closes it |
| `full` | None: the share has its most viewers, or the visitor or the server its most open streams | The server closes it |

A comment line every 25 seconds keeps the stream alive: Cloudflare ends a response that is silent for 125 seconds. `no-transform` keeps Caddy from compressing the stream. Only the stream sends it: on a page it would stop Cloudflare's analytics (`STACK.md`, Public use).

The relay lives on `globalThis`, because Next.js may load a module once per route.

## Environments and Deployment

As in `STACK.md`, with nothing different. Production is `https://salip.piloo.site`, staging is `https://staging-salip.piloo.site`. There is no variable to set in either. Staging and production are separate processes, so they share no shares.

A deploy restarts the server. Asked to stop, the server closes every stream at once, so that it exits without waiting for the viewers; Data Flow (Update) says how shares come back.

## Testing Strategy

| Kind | Covers |
| --- | --- |
| Vitest, unit | `match` (ranks with ties, both win rules, empty scores, removed rounds), `csv` (round trip, each separator, a file saved again by a spreadsheet, every error), snapshot validation, `relay` (limits, expiry, restoring, wrong key) with a fake clock |
| Vitest, component | The settle moment in `table`, the completed round that calls the Scoreboard, Undo, the score pad, the empty and ended states |
| Playwright | A whole match at the three sizes: first visit, players, scores, settle, end, reopen, export, import. The toggle pressed, dragged, and let go halfway, drawing together and opening. Fullscreen in and out with one button. Undo of a removed player, a new match, and an import. A share across two browser contexts: open, update, stop, expiry message, reconnect. Theme modes, and the reduced-motion preference. The forms of the cursor, at the laptop size. Stopping the server (`e2e/stop.spec.ts`): with a viewer connected, SIGTERM and SIGINT end the process within 2 s |
| Playwright, every engine | The main flow in one file, with touch, at the size of the phone and of the tablet, in Chromium, Firefox, and WebKit (`STACK.md`, Quality bar, Mobile): a first visit, players, a completed round that calls the Scoreboard, both windows, a share opened as a viewer, the end and its finale, and the match found again after a reload. Firefox and WebKit run in CI as jobs of their own, in Playwright's container image, pinned by digest at the version of `@playwright/test` |
| Lighthouse CI | `/`, and `/s/[id]` of a share the run creates first |
| Load script `scripts/load-shares.mjs` | NFR-05, run by hand against a local production build before the first release, and again when the relay changes |
| By hand at staging | NFR-02 over Cloudflare, and one stream left silent for longer than 125 seconds |

## Directory Structure

| Folder | Holds |
| --- | --- |
| `src/app/` | Routes: `/` (the application), `/s/[id]` (the shared Scoreboard, not indexed), `/api/shares/[id]`, the manifest, and the metadata; and the application's shell, with the toggle, the bar's Share and Settings, and sharing |
| `src/match/`, `src/csv/` | Pure scoring rules and the CSV format |
| `src/store/`, `src/share/` | The match on the device, and the browser's side of a share |
| `src/relay/` | The server's side of a share, with every limit in `limits.ts` |
| `src/table/`, `src/scoreboard/`, `src/motion/`, `src/ui/` | The Table's board and Match card, the Scoreboard, their motion with the cursor, and the shared controls |
| `scripts/` | The icon generator, the servers that the end-to-end and performance tests run the build on (`serve-shared.mjs` adds one running share for Lighthouse), and the load script |
| `public/` | The application's copies of the two logo files (`logo/`) and the install icons (`icons/`) |
| `e2e/` | Playwright tests |
| `docs/` | These documents, and the research they rest on |
