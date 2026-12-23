# PRD — Salip

## Background

People who play for points (a card game such as remi, a class quiz, a neighbourhood contest, a casual esports evening) keep score on paper, in a chat, or in a spreadsheet. The one who writes adds the totals by hand after every round, the others keep asking who is ahead, and nothing on the table looks like a contest. Score-keeping apps solve the adding but show the result as a plain list, or ask for an installation and an account first.

Salip opens in a browser, takes the scores round by round, and turns every round into a moment to watch: totals climb, players overtake one another, and the leader takes over the screen.

## Goals

1. A first-time visitor records the first round of a match without an account, an installation, or an explanation.
2. The operator never adds or sorts anything by hand: totals, ranks, and the leader are always right after a settle.
3. Everyone in the room can follow the standings from a distance, on the operator's device or on a second one.
4. Every settled round is worth watching: an overtake and a change of leader are visible as motion, not only as changed numbers.
5. A match survives a closed page, and can be taken out as a CSV file and brought back.

## Non-Goals

- Accounts, sign-in, and profiles.
- Storing matches on a server, a history of matches, and statistics across matches. A CSV file is the archive.
- Two operators editing one match, or handing a match to another device other than by CSV.
- Rules of particular games: automatic scoring, target scores, brackets, timers, and turn order.
- Undo. Destructive steps ask first instead.
- Working without a connection from a cold start. A page already open keeps scoring without one.
- Analytics of its own, advertisements, and payments. Cloudflare counts the visits of every application of the workspace (`STACK.md`, Public use).
- An interface in more than one language.

## User Personas

### Raka, the scorekeeper at the table

Plays remi with four or five friends and writes the scores on his phone between hands. He wants to type six numbers and be back in the game. Paper makes him the accountant of the evening, and negative scores make his sums wrong.

### Dina, the organiser with a screen

Runs a class quiz or a community contest with up to eight people or teams, from a laptop, with a projector or a television in the room. She wants the room to see the standings and feel the tension, without showing them her typing. A spreadsheet on the projector does neither.

### The viewer

Sits across the table or at the back of the room and wants one answer at a glance: who is ahead, and by how much. Opens a link or looks at a screen, and edits nothing.

## Functional Requirements

| ID | Requirement | Persona | Priority |
| --- | --- | --- | --- |
| FR-01 | Salip has two windows. The Scoreboard is the main one: the application opens on it, and it is only for watching. The Table holds everything that can be edited or set, in three panels: Table (players and scores), Match (win rule, rounds, end, new match, CSV), and Display (theme mode, fullscreen, share). A reload stays in the window that was in view. | All | Must |
| FR-02 | The operator adds, renames, and removes players: 1 to 8 of them, each name up to 24 characters. An unnamed player is shown as "Player N". Removing a player who has scores asks for confirmation. A player added later starts with empty scores. | Raka, Dina | Must |
| FR-03 | A match starts with 20 rounds. The operator adds and removes rounds at the end, from 1 to 100 rounds. Removing a round that holds scores asks for confirmation. | Raka, Dina | Must |
| FR-04 | The operator enters, changes, and clears each score: a whole number from −99,999 to 99,999. An empty score counts as 0 in the total and stays visibly empty. A negative score can be entered on a touch screen as easily as a positive one. | Raka, Dina | Must |
| FR-05 | The Table panel shows one row per player and one column per round, with the player's rank and name at the start of the row and the total at its end. Rank, name, and total stay in view while the rounds scroll. | Raka, Dina | Must |
| FR-06 | Scores settle when the cursor leaves the round it was in: by moving to another round, by confirming the last player's score, or by leaving the scores altogether. Moving between players inside one round does not settle. At a settle the totals, the ranks, the order, and the highlight change on the Table and the Scoreboard at the same moment. | Raka, Dina | Must |
| FR-07 | The operator sets the win rule of the match, "Highest wins" (default) or "Lowest wins", and can change it while the match is live. It decides the ranks, the order in both windows, the leader, and the champion. Players with equal totals share a rank and keep the order in which they were added. | Raka, Dina | Must |
| FR-08 | Every player at rank 1 is highlighted in both windows and looks different from every other player, by more than colour. Nobody is ranked or highlighted before the match holds a score. | All | Must |
| FR-09 | The Scoreboard shows the standings and nothing else: each player's rank, name, and total, as columns side by side with rank 1 at the far left. All columns, names, and totals have the same size but those of rank 1. Nothing on it can be edited. | All | Must |
| FR-10 | On one device the operator switches between the Scoreboard and the Table at any time, on every device size, with a small navbar that does nothing else. On the Scoreboard the navbar leaves by itself after 3 seconds and returns at a touch, a key, or a movement of the pointer. | Raka, Dina | Must |
| FR-11 | The operator starts a share and gets a scoreboard link, shown as text, as a copy button, and as a QR code. Whoever opens it sees the Scoreboard and nothing else, and can change nothing. Each settle, rename, and change of the match shows there without a reload. | Dina, viewer | Must |
| FR-12 | The operator stops the share at any time. The link then dies at once: open viewers see "Sharing ended", and the link never works again. A new share has a new link. A share also ends by itself after 6 hours without a change to what the Scoreboard shows. | Dina, viewer | Must |
| FR-13 | A viewer whose connection drops keeps seeing the last standings with a sign that it is reconnecting, and catches up by itself. The operator sees whether the share is live or reconnecting. | Dina, viewer | Must |
| FR-14 | When a share cannot start or be joined because a limit of `docs/SECURITY.md` is reached, the person is told so in plain words, and scoring goes on unaffected. | Dina, viewer | Must |
| FR-15 | The operator ends the match at any round, once it holds a score, after a confirmation. The Scoreboard comes into view and, like the shared ones, plays the finale: the players drop out one by one from the last rank up, then the champion fills the screen with the final standings. The scores are locked. Joint champions share the finale. | All | Must |
| FR-16 | The operator reopens an ended match to correct it. Ending it again plays the finale again. | Raka, Dina | Must |
| FR-17 | The operator starts a new match, either with the same players or empty, after a confirmation that offers an export first. | Raka, Dina | Must |
| FR-18 | The operator exports the match as a CSV file that opens as a readable table in a spreadsheet: ranks, names, every round, and totals. | Raka, Dina | Must |
| FR-19 | The operator imports a CSV file that Salip exported, also after a spreadsheet saved it again, and gets the same match back. It replaces the current match after a confirmation that offers an export first. A file that cannot be read changes nothing, and the message says what is wrong and in which row. | Raka, Dina | Must |
| FR-20 | The match is saved on the operator's device at every change and is there when the page is opened again in the same browser. In Safari, which may delete it after 7 days of use without a visit, a note beside the export says so. | Raka, Dina | Must |
| FR-21 | A first visit opens the Scoreboard with two sample players at 0 and one call to enter scores, which leads to the Table. The call stays until the match holds a score. The Table points to the next step: name the players, enter the first round. | Raka, Dina | Must |
| FR-22 | The theme mode is dark, light, or system (default), chosen per device and remembered there. The page never flashes the wrong mode while loading. | All | Must |
| FR-23 | Both windows can fill the whole screen, on the shared Scoreboard too. An iPhone browser has no fullscreen for a page, so there the same button opens the clean view. | All | Must |
| FR-24 | The screen does not go to sleep while the Scoreboard is in view, on devices that allow it. | Dina, viewer | Should |
| FR-25 | Salip can be added to the home screen of a phone or a tablet, where it opens without the browser's bars. | Raka | Should |
| FR-26 | With a mouse or a trackpad Salip has a cursor of its own, whose form says whether what is under it can be clicked, typed into, or neither. | Raka, Dina | Should |
| FR-27 | A visible link, "Report a problem", leads from the Table to the contact section of the main application, `https://piloo.site/#contacts`. It opens beside Salip, so the match stays in view. | All | Must |

## Non-Functional Requirements

| ID | Requirement | Measure |
| --- | --- | --- |
| NFR-01 | Performance | The Quality bar of the workspace's `STACK.md`, on the application page and the shared Scoreboard page |
| NFR-02 | Live updates | A settle reaches an open viewer within 1 s at the 95th percentile, measured at staging over the real path with 10 viewers |
| NFR-03 | Smooth motion | The settle of 8 players on the Scoreboard holds 50 frames per second or more on a mid-range Android phone, and no settle lasts longer than 1.8 s |
| NFR-04 | Recovery | A viewer whose connection returns shows the current standings within 10 s; a restart of the server ends no share whose operator's page is open |
| NFR-05 | Capacity | 500 active shares and 2,000 connected viewers stay below 600 MB of memory on the host, shown by a load script before the first release |
| NFR-06 | Accessibility | WCAG 2.2 level AA; details in `DESIGN.md` |
| NFR-07 | Legibility | With 8 players on a 1440×900 screen, totals of up to four characters on the Scoreboard are at least 48 px tall. At every size of `STACK.md`, 8 players need no scrolling |
| NFR-08 | Privacy | Names and scores leave the device only while a share is live, and are never written to disk or logged on the server |
| NFR-09 | Language and money | The interface is in English. The application earns no money in any way |

## Success Metrics

The application does not measure how it is used, so these are observed, not tracked.

- Five people who never saw Salip each record a first round within 60 seconds of opening it, without help.
- The PO runs one whole remi evening on it, five players or more, without going back to paper.
- In that evening nobody asks who is ahead while a Scoreboard is in view.

## Release Scope

Release v1.0.0 holds FR-01 to FR-27 and NFR-01 to NFR-09. Nothing is deferred.
