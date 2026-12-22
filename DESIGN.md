# Design — Salip

## Brand Identity

### Name

**Salip**, said "SAH-lip". From the Indonesian *menyalip*: to pass the one in front of you. It names the moment the whole application is built around, a player overtaking another, and it is short enough to say across a card table.

### Personality

- **Fast.** A score is in within seconds, and nothing on the screen waits for an animation to end.
- **Heated.** It treats a card game among friends as a final worth broadcasting.
- **Exact.** Numbers are always right, always aligned, and never decorated until they are hard to read.
- **Fair.** The last player is shown as clearly as the first; only the leader's lane is louder.

### Logo

Supplied by the PO: `salip_black.svg` on light backgrounds, `salip_white.svg` on dark ones. Four bars that shift past one another, their ends cut at 45 degrees, form an S: the lanes of the Scoreboard in the middle of an overtake.

Icon background: Signal orange, `oklch(0.70 0.20 45)`, with `salip_black.svg` on it, in both theme modes.

### Page titles

The category is "Live Scoreboard": the application's page is titled `Salip | Live Scoreboard`. The shared page is `Scoreboard | Salip` until it knows the match, then `<match name> | Salip`.

## Theme and Art Direction

### Theme

**Esports Broadcast leads.** The Scoreboard, the panel switch, and the finale behave like the graphics of a live final: cut slabs, hard wipes, names set wide and heavy, and a pace that is quick in and firm at the stop.

**Swiss Grid with a Cyber-Brutalist hand carries the Table.** Square cells, thin rules, one strict grid, no rounded corners, no shadows. It is the workbench: quiet, so that typing six numbers is easy.

**Tactical HUD adds the instruments, on both panels.** Corner brackets lock on to the active cell, labels are small and monospaced, and every label carries information, such as `ROUND 07/20` or `LIVE`. No invented coordinates, codes, or readouts.

### Art Direction

**The match is a race, seen from the side.** Every player drives a lane. The front edge of the lane shows how far that player is behind the leader, so the gap is seen before the number is read. A round settles, the lanes surge or fall back, and whoever passes cuts across the lanes in between. The leader's lane breaks out of the layout: it opens to both edges of the screen, turns yellow, and its letters widen.

One cut is the signature, and it is the logo's: 45 degrees, falling to the right, so that the foot of a shape runs ahead of its head. It belongs to what moves or acts: the front edge of lanes, wipes, the main button. The back edge of a lane, and everything that is typed into, stays upright and square.

What it looks to: the forward momentum and the flexible grid of [BUCK's identity for VALORANT Champions](https://buck.co/work/valorant-champions), and the discipline of the posters in [The Swiss Grid](https://swissgrid.posterhouse.org/). It borrows their attitude, not their shapes.

What it is not: Valorant's red and teal, its shapes, or its typeface; neon on black; glitch noise; glass panels; gradients; fake military data.

## Design Principles

1. **The gap before the number.** Position, length, and size tell who is ahead; the digits confirm it.
2. **Motion is the news.** Something moves only because something in the match changed, or because someone acted.
3. **One loud thing.** Only the leader is yellow. Only the main action is orange.
4. **Typing is never interrupted.** No animation takes the focus, moves the cell being typed in, or delays the next number.
5. **Read it from the sofa.** The Scoreboard is judged from three metres away, the Table from an arm's length.

## Color

Black and white are the workspace's two. Contrast against the background each token is used on is at least 4.5:1 for text and 3:1 for lines and states.

| Token | Dark mode | Light mode | Use |
| --- | --- | --- | --- |
| `background` | Black `oklch(0.17 0.008 50)` | White `oklch(0.93 0.012 85)` | The page |
| `text` | White `oklch(0.93 0.012 85)` | Black `oklch(0.17 0.008 50)` | Names, numbers, headings |
| `muted` | `oklch(0.74 0.02 215)` | `oklch(0.44 0.03 215)` | Labels and secondary text |
| `lane` | Petrol `oklch(0.38 0.07 215)` | Ice `oklch(0.86 0.05 215)` | Lanes of everyone but the leader, the active round's column |
| `surface` | Deep petrol `oklch(0.27 0.045 215)` | Soft ice `oklch(0.90 0.03 215)` | Bars, dialogs, the score pad |
| `line` | `oklch(0.60 0.03 215)` | `oklch(0.58 0.03 215)` | Grid rules and borders of controls |
| `action` | Signal orange `oklch(0.70 0.20 45)` | The same | The main action, the leading edge of every wipe. Text on it is black |
| `action-text` | Signal orange `oklch(0.70 0.20 45)` | Burnt orange `oklch(0.50 0.15 42)` | Links, focus rings, the brackets on the active cell, error text |
| `leader` | Champion yellow `oklch(0.88 0.18 98)` | The same | The leader and the champion, nothing else. Text on it is black |

- Hover raises the lightness of a token by 0.04, active lowers it by 0.04, disabled halves its chroma and uses `muted` for text.
- In light mode yellow and white are close, so the leader's lane has a black rank slab and a black front edge there.
- The browser's own bars take `background`. The web app manifest holds one colour only, the dark mode's `background`.

## Typography

| Role | Typeface | Setting |
| --- | --- | --- |
| Application name | Antonio | 700, upper case, black or white |
| Player's name on the Scoreboard | Saira | Weight 700, width 75, upper case; the leader's weight 800, width 125 |
| Totals | Saira | Weight 800, width 100, tabular figures |
| Headings and buttons | Saira | Weight 700, width 87, upper case |
| Text and dialogs | Saira | Weight 450, width 100, sentence case |
| Labels, round numbers, single scores | Martian Mono | Weight 500, width 87, labels in upper case with 0.04 em of spacing |

Sizes: 12, 14, 16, 20, 28, 40 px for the interface. Names and totals on the Scoreboard take their size from the height of their lane: totals 68% of it, names 46%. Line height is 1.4 for text and 1 for everything on a lane. Input text is never below 16 px, because Safari on the iPhone zooms into smaller fields.

A name that is too long for its lane first narrows to width 50, then shrinks to no less than 60% of its size, and only then ends in an ellipsis; the total never shrinks for it. On a phone the totals are 56% of the lane, so that a name of eight letters of ordinary width is whole even in the shortest lane beside a total of three digits and a sign. On a tablet held upright, the widest of such names end in an ellipsis there. Letters outside Latin fall back to the system's sans serif.

## Layout and Spacing

Spacing in steps of 4 px. Corners are square everywhere. No shadows: layers are told apart by `surface` and `line`. The gap between lanes is 6 px.

### The Scoreboard

- **Header:** the match name at the left; at the right `ROUND 07/20`, the win rule, and `LIVE` or `FINAL`.
- **Lanes** fill the rest of the height. The leader's lane is 1.6 times as tall as the others. Up to 16 lanes fit without scrolling on every device; no lane is taller than 140 px, the leader's 220 px, and on a phone 84 px and 136 px. When the lanes do not fill the height they sit in its middle. On a screen lower than 512 px, such as a zoomed window or a phone on its side, no lane is lower than 32 px and the lanes scroll.
- **A lane** holds, from the left, the rank on a slab of its own, the name, and at its front edge, clear of the cut, the total. Its length runs from 58% of the width for the last player to 100% for the leader, in proportion to the gap between their totals. When everyone is equal, all lanes are full length.
- **The leader's lane** goes past the margins to both edges of the screen.

| | Laptop | Tablet | Phone |
| --- | --- | --- | --- |
| Margins | 48 px | 32 px | 16 px |
| Header | One line, 72 px | One line, 64 px | Two lines, 72 px |
| Shortest lane | 58% | 62% | 78% |

### The Table

One grid: rank, name, the rounds, total. The rank, the name, and the total stay in place while the rounds scroll sideways between them. After the last player a row adds a player; after the last round a column adds a round.

| | Laptop | Tablet | Phone |
| --- | --- | --- | --- |
| Name column | 240 px | 180 px | 116 px |
| Round column | 72 px | 68 px | 60 px |
| Total column | 112 px | 96 px | 68 px |
| Row height | 48 px | 52 px | 52 px |
| Entering scores | Keyboard | Score pad docked at the bottom | Score pad docked at the bottom |

The score pad follows the input, not the width: it appears for a touch and stays away for a keyboard.

### The application around them

| | Laptop | Tablet | Phone |
| --- | --- | --- | --- |
| Top bar | Name of the application, match name, panel switch, Share, menu, fullscreen, End match | The same, with icons for all but the switch and End match | Match name, Share, menu |
| Bottom bar | None | None | Panel switch, End match |
| Menu | Win rule, New match, Export CSV, Import CSV, Theme | The same | The same, and fullscreen, in a sheet from the bottom |

End match and, once the match has ended, Reopen are one control, and Reopen is a plain button. New match is also offered under the last picture and under the ended Table, on the operator's device only. While the score pad is out, End match is a plain button, so that Next is the one orange action.

In fullscreen and in the clean view the bars leave. Moving the pointer or tapping brings a small Exit control back for 3 seconds. The shared Scoreboard has no bars, only fullscreen and theme at the end of its header. Opened from the home screen, where the browser has no back button, it also has a way back: an arrow, "Back to Salip", at the start of the header, and a button of the same words under the message where there are no standings.

## Interface Components

| Component | States and behaviour |
| --- | --- |
| Main button | Orange, its right end cut like a lane, black text. One per view. Hover and focus as in Color; while working it shows its verb in progress, such as "Starting…". Disabled: its orange at half chroma, as a 40% wash over what it stands on, with muted text |
| Plain button | Square, bordered with `line`, text in `text` |
| Icon button | 44 px target, a Lucide icon of 20 px, always with an accessible name; a tooltip on hover |
| Panel switch | Two halves, TABLE and SCOREBOARD. The chosen half is filled with `text` and set in `background` |
| Score cell | Empty (a faint dot), filled, active (corner brackets), locked (match ended), invalid (keeps the old value and says why) |
| Rank slab | A number, or a dash before the first score. The leader's holds a filled triangle pointing forward beside the number, so the highlight never rests on colour alone |
| Score pad | Digits, `±`, delete, Next (orange), and Done. `±` works before or after the digits. Next goes to the next player, and after the last player to the next round. Done leaves the scores |
| Remove player | An icon button at the end of the name cell, shown while the name has the focus and, with a mouse, while the pointer is on the row. The only player of a match has none |
| Stepper for rounds | Minus, the number, plus; the number can be typed |
| Dialog | Says what will happen and what is lost, in one sentence. Its buttons name the action ("Remove Raka", "Keep"), never "OK". Destructive dialogs start with the focus on the safe button |
| Share panel | Before: one sentence and "Start sharing". Starting: the button reads "Starting…", with "Cancel". Refused: the reason in words, and "Start sharing" again. Live: the QR code, black on white in both theme modes, the link, "Copy link", the state (Live or Reconnecting), and "Stop sharing", with the line "Stopping ends this link for good." Stopping, while the server has not heard of it: one sentence that says so. While the panel is closed, the Share control says the state: Live, Reconnecting, or Stopping |
| Shared Scoreboard states | Connecting, live, reconnecting (the last standings stay, with a label in the header), sharing ended, not live, full. Where there are no standings, the logo and the name stand where the header is, and a heading and one sentence in the middle of the screen |
| Message | A slab at the bottom for 5 seconds, for what succeeded; errors stay until dismissed. After a copy on a phone it sits at the foot of the share sheet, and covers none of its controls |

**First visit.** The Table with "Player 1" and "Player 2", the match name in edit mode, and one line under the grid that names the next step and disappears after the first settle.

**Keyboard on the Table.** Arrows move between cells. Enter goes to the next player, and after the last one to the first row of the next round. Tab leaves the scores. Escape restores the value before the edit.

## Motion

| Token | Value | Use |
| --- | --- | --- |
| `quick` | 120 ms, `cubic-bezier(0.2, 0, 0, 1)` | Hover, focus, press, brackets |
| `cut` | 320 ms, `cubic-bezier(0.7, 0, 0.1, 1)` | Wipes, dialogs, the panel switch |
| `surge` | 620 ms, `cubic-bezier(0.6, 0, 0, 1)` | Lanes moving and changing length |

- Things accelerate hard and stop hard. Nothing bounces, floats, or fades in slowly.
- A settle lasts at most 1.8 seconds. A new settle during it sends the running one to its end at once and plays from there.
- Motion changes transforms, clip paths, and opacity. The width of letters is the one exception, and it changes only for a player who gains or loses the lead.
- **Reduced motion:** nothing travels. Orders and numbers change at once with a 150 ms fade, the finale becomes its last picture, and the ambient stripes stand still.

## Effects

| Effect | What the visitor sees | Where it is used | Settings | Tablet and phone |
| --- | --- | --- | --- | --- |
| Overtake (count-up + surge + lane crossing) | A round settles. Each change flashes at the front edge of its lane (`+25`), the totals run to their new value, the lanes surge or fall back to their new length, and whoever gained rank cuts over the lanes being passed, with an orange leading edge | Scoreboard, at every settle | Changes 200 ms, totals 500 ms, lanes `surge`, starting 40 ms apart from the last rank up. Climbers lie above the ones they pass | The same |
| Leader takeover | A new leader's lane is cut open by a yellow wipe, breaks out to both edges of the screen, and its letters widen; the old leader's lane drains back to petrol and its letters narrow | Scoreboard, after the crossing | Wipe `cut`, opening and letters 400 ms, overlapping by half | The same; on the phone the letters switch width in one step under the wipe |
| Row settle | Rows slide to their new order, and the leader's rank slab turns yellow | Table, at every settle | `cut`, no numbers running, no crossing edge | The same |
| Target brackets | Four corner brackets snap on to the active cell and travel to the next one | Table | `quick`, `action-text`, 2 px | The same, following the score pad |
| Shutter | Three cut slabs, orange, petrol, then the new panel, cross the screen from left to right | Switching panels, reopening a match, and entering fullscreen | `cut`, 60 ms apart | The same, two slabs on the phone |
| Grid start | The lanes shoot in from the left edge, one after another, and stop in place | First view of the Scoreboard, and a viewer opening a link | `surge`, 50 ms apart. The header and the text are painted before it, so it delays nothing | The same |
| Lane in, lane out | A new player's lane drives in from the left; a removed one leaves to the right and the others close up | Both panels | `cut` | The same |
| Speed stripes | Faint stripes at the angle of the cut drift forward inside the leader's lane | Scoreboard, while the match is live | Black at 6%, one stripe width in 4 seconds, stopped while the page is hidden | The same on the tablet, still on the phone |
| Finale | The header turns to `FINAL`. From the last rank up, each lane is struck by an orange cut and falls off the screen, faster and faster. The last two hold for a moment. Then the champion's yellow lane grows until it fills the screen, the name set as wide and large as fits, the total running up from zero. The final standings slide in along the bottom | Scoreboard, when a match ends | 4 seconds with 6 players, never over 7. The hold is 700 ms. Joint champions share the yellow screen in equal bands. Any key or tap skips to the last picture. Players level on a rank drop together, and the champions never drop. The last picture stays until the match is reopened or replaced; where everyone is a champion the bands are the standings, and where a screen is too low for it, such as a phone held sideways, it scrolls | The same; on the phone the standings take the lower half |
| Slab fill | The cut end of a button slides across it and fills it | Buttons | `quick` | Not on touch: a press darkens the button at once |

## Accessibility

- WCAG 2.2 level AA, in both theme modes.
- Everything works with a keyboard alone. The focus ring is 2 px in `action-text` with a 2 px gap, on the orange and the yellow in `text`.
- The Table is a real table with row and column headers, and each score field is named by its player and round: "Raka, round 7".
- A settle is announced once, in one sentence, politely: "Round 7. Dina leads with 45. Raka 30. Bimo 0." On the shared Scoreboard too.
- The leader is marked by lane size, letter width, the triangle, and the words "Leader" or "Champion" for a screen reader, not only by yellow.
- Targets are at least 44 px on a touch screen.
- Nothing flashes more than twice in a second.
- The page can be zoomed to 200% without losing a function; the Scoreboard then scrolls.

## Voice and Tone

A good commentator: short, certain, and on everybody's side. Labels are nouns or verbs in capitals; sentences are plain. No exclamation marks, no jokes at a player's cost, no blame for a mistake.

| Moment | Right | Wrong |
| --- | --- | --- |
| Next step on a first visit | "Name your players, then enter round 1." | "Welcome to Salip! Let's get started!" |
| Removing a player | "Remove Raka and 6 scores?" | "Are you sure?" |
| Ending the match | "End the match? Scores are locked, and you can reopen it." | "This action will finalize the session." |
| Starting a new match | "Start a new match? The scores of this one are lost." With no score yet: "The name and players of this one are lost." | "Reset all data?" |
| Sharing | "Anyone with this link can watch. Only you can edit." | "Broadcast room created successfully" |
| Limit reached | "Sharing is full right now. Your match keeps going here; try again in a few minutes." | "Error 503" |
| Link that ended | "Sharing ended. Ask the scorekeeper for a new link." | "Room not found" |
| Import failed | "Row 9: "abc" is not a score. Nothing was changed." | "Invalid file" |
