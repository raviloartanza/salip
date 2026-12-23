# Design — Salip

## Brand Identity

### Name

**Salip**, said "SAH-lip". From the Indonesian *menyalip*: to pass the one in front of you. It names the moment the whole application is built around, a player overtaking another.

### Personality

- **Objective.** It states the standings the way a timetable states departures: large, exact, without comment.
- **Kinetic.** Type and blocks move whenever the match does, and always for a reason.
- **Quick.** A score is in within seconds; nothing waits for an animation.
- **Bare.** What is not needed to read the standings is not there.

### Logo

Supplied by the PO: `salip_black.svg` on light backgrounds, `salip_white.svg` on dark ones. It looks the same after half a turn, and the navbar uses that (Effects, Half turn). Its 45-degree cuts belong to the logo alone; the only other thing that ever stands at that angle is the cursor's "×".

Icon background: the accent, `oklch(0.643 0.244 32)`, with `salip_black.svg` on it, in both theme modes.

### Page titles

The category is "Live Scoreboard": the application is titled `Salip | Live Scoreboard`, the shared page `Scoreboard | Salip`.

## Theme and Art Direction

### Theme

**Classic Swiss Kinetic.** The International Typographic Style of the 1950s and 1960s, set in motion. A strict grid, everything flush left, empty space used on purpose, one sans-serif family, three flat colours, and type so large that it is the picture. Kinetic means that this order is alive: letters gain width and weight, figures roll like a station board, and blocks travel along the grid.

### Art Direction

**The standings are a poster that keeps redrawing itself.** Each player is a standing column; the name runs up the column in letters as large as the column allows. The leader's column is wider and in the accent. When a round settles, the columns change places in front of the reader's eyes, and the accent moves house.

The Scoreboard is the poster: columns and nothing else. The Table is its workshop: the same grid, the same type, smaller, with every tool and setting in it.

What it looks to: classic Swiss posters, and [the same posters set in motion](https://www.webdesignerdepot.com/2016/01/swiss-in-css-animating-the-international-typographic-style/).

What it is not: diagonal cuts, stripes, corner brackets, small monospaced labels, capitals with wide spacing, gradients, shadows, rounded corners, glass, glow, texture, and any ornament that carries no information. No grey.

## Design Principles

1. **Type is the image.** Before adding anything, make the type larger.
2. **The grid is the only path.** Everything stands on it and moves along it, straight.
3. **The accent is news.** It marks the leader, the one main action, and what is active now. It fills the screen once: in the finale.
4. **Every component moves, by one rule.** A control that changes state shows it in form, not only in colour.
5. **Entering a score is never delayed.** Motion runs behind the hand, not in front of it.

## Color

Three colours in the proportion 60, 30, 10: a neutral field, a second for type, bars, and panels, and the accent. No other hue and no grey.

| Token | Light mode | Dark mode | Use |
| --- | --- | --- | --- |
| `field` (60) | White `oklch(0.93 0.012 85)` | Black `oklch(0.17 0.008 50)` | The page, the columns, the Table |
| `ink` (30) | Black `oklch(0.17 0.008 50)` | White `oklch(0.93 0.012 85)` | Type, rules, the navbar, the Match and Display panels, the score pad. On it, type is `field` |
| `accent` (10) | `oklch(0.643 0.244 32)` | The same | The leader's column, the main action, the active cell and tab. On it, type is black in both modes |

The accent is a base colour with flat steps, never a smooth gradient: `accent-press` `oklch(0.72 0.17 32)` while pressed, lighter so that black type on it keeps its contrast, and `accent-text` for text and icons under 24 px, `oklch(0.52 0.198 32)` on white and the base on black, because the base has a contrast of 3.03:1 on white and is allowed there only for large type and blocks. In the finale the rows run through all steps, from the lightest at the top to `oklch(0.52 0.198 32)` at the bottom.

What another design does with grey is done with weight: secondary text is weight 400 beside 700, a placeholder is weight 300, a disabled control is an outline with weight 300. Rules are 2 px in `ink`.

## Typography

One family: **Archivo**, variable, width 62 to 125, weight 100 to 900. The application's name alone is set in Antonio 700, as the workspace asks, in the case "Salip".

| Role | Setting |
| --- | --- |
| Name on a column | Weight 700, width 100; the leader's weight 800, width 125. As typed, no capitals forced |
| Rank and total on a column | Weight 700, tabular figures; the leader's weight 800 |
| Panel titles | Weight 700, 40 px on the laptop, 28 px on the tablet and the phone, tracking -0.02 em |
| Navbar, tabs, buttons | Weight 500, 700 when active, 16 px, sentence case |
| Text | Weight 400, 16 px |
| Scores | Weight 500, tabular figures, 18 px |

Sizes: 14, 16, 18, 28, 40 px for the workshop; on the poster the size follows the column. Line height is 1.4 for text and 0.9 for large type. Input text is never below 16 px, because Safari on the iPhone zooms into smaller fields. Letters outside Latin fall back to the system's sans serif.

**The name on a column** is turned a quarter to the left, so it reads from the bottom up, and starts just above the total. All names but the leader's share one size: the largest that fills the column's width while the longest name, narrowed to width 62, still fits the height, and never less than 45% of the column's width or a sixth of the height that the name has, whichever is smaller. A name takes its own width of the typeface, 100 where it fits and down to 62 where it does not; one that is still too long ends in an ellipsis.

**The totals** share one size in the same way, set by the longest one: they narrow to width 62 before they shrink. The leader's name and total are sized by the same rule in the wider column. A rank is half the size of the totals of its column and never smaller than 14 px.

## Layout and Spacing

Spacing in steps of 8 px. Square corners, no shadows. Twelve columns on the laptop, eight on the tablet, four on the phone.

### The Scoreboard

- Nothing but the columns, edge to edge, over the whole height, parted by 2 px rules. No header.
- **A column** holds, from the top: the rank, the name, the total. Rank and total are level, flush left, and stand on the same lines in every column.
- **Order:** rank 1 at the far left, then 2, 3, and on to the right. At most 8.
- **Width:** all columns are equal but the leader's, which is 1.75 times as wide and never more than 56% of the screen. Joint leaders are all wide and all in the accent. When everybody leads, or nobody has a score, all are equal; without a score there is no rank and no accent.
- The lowest 56 px stay free of content, for the navbar.

It is the same on the laptop, the tablet, and the phone: only the sizes follow the width.

### The navbar

Two words with the logo between them, `Scoreboard`, logo, `Table`, on one `ink` block 44 px high, bottom centre, on every device. It only switches windows. On the Scoreboard it sinks out of the screen after 3 seconds without a touch, a key, or a movement of the pointer, and rises again at the next one. On the Table it stays.

### The Table window

Three panels.

| Panel | Holds |
| --- | --- |
| **Table** | One row per player, one column per round, and the total: rank, name, scores. Adding, renaming, and removing players; entering scores |
| **Match** | Win rule, number of rounds, End match or Reopen, New match, Export CSV, Import CSV |
| **Display** | Theme mode, fullscreen, and Share with its link and QR code. At its foot the link "Report a problem" |

| | Laptop | Tablet | Phone |
| --- | --- | --- | --- |
| Panels | All in view: Table on `field` over eight of the twelve columns, Match above Display on `ink` over four | Tabs at the top, one panel in view | The same as the tablet |
| Name column | 240 px | 180 px | 120 px |
| Round column | 72 px | 72 px | 60 px |
| Total column | 112 px | 96 px | 72 px |
| Row height | 56 px | 56 px | 56 px |
| Entering scores | Keyboard | Score pad docked at the bottom, over the navbar | The same as the tablet |

Rank, name, and total stay in place while the rounds scroll sideways. The score pad follows the input, not the width: it appears for a touch and stays away for a keyboard. The panels keep what was done in them when another is in view. A new match and an import bring the Table panel into view. While a share runs, the Display tab carries a small square, filled while it is live and hollow while it reconnects or stops. On a phone held sideways the panels have no title, and the score pad stands in two rows.

### The shared page

The same Scoreboard, for watching. Where the application has its navbar, it has a bar of the same form: `Fullscreen`, logo, `Theme`. It leaves and returns in the same way. The only word that may appear beside the standings is "Reconnecting", while the connection is down: the bar then stays on the screen and holds it in place of `Fullscreen`, the logo, and `Theme`. Opened from the home screen, the bar also holds "Back". "Back", and "Exit" in fullscreen, stay beside "Reconnecting".

In fullscreen and in the clean view nothing changes on the Scoreboard but the browser's bars; the navbar keeps leaving and returning, and holds "Exit" after `Table`.

## Interface Components

Every component has a form for each state and one motion between them.

| Component | Form and states | Its motion |
| --- | --- | --- |
| Navbar and tabs | The active word is weight 700 and width 110 on the accent; the others weight 500 | The accent block slides along the bar to the new word while the letters gain and lose width |
| Main button | An accent block, black type, flush left, an arrow at its right end. One per panel | Under the pointer the arrow travels to the edge and the letters widen; pressed, the block gives 2 px |
| Plain button | A 2 px outline in the colour of its text | An `ink` block fills it from the left; the type changes colour where the block passes |
| Icon button | 44 px target, a Lucide icon of 20 px, always with an accessible name | The icon shifts one step in the direction of its meaning (down for export, up for import) |
| Choice (win rule, theme mode) | Words side by side; the chosen one on the accent | The accent block slides to the choice |
| Stepper for rounds | Minus, the number at 40 px, plus; the number can be typed | The figure rolls up or down; the Table's columns enter or leave at the same moment |
| Score cell | Empty, filled, active (an accent frame of 2 px), locked, invalid (keeps the old value and says why) | The frame travels from cell to cell; a settled score rolls in the total |
| Name field | The name itself, with a 2 px rule under it while it has the focus | The rule draws from left to right |
| Remove player | An icon button at the end of the name cell, shown while the name has the focus and, with a mouse, while the pointer is on the row. The only player has none | The row closes to the left and the others move up |
| Score pad | Digits, `±`, delete, Next (accent), Done, on `ink`. `±` works before or after the digits. Next goes to the next player, and after the last player to the next round | It rises from the bottom edge; a pressed key fills with the accent and empties |
| Dialog | A block at the left third on the laptop, from the bottom on the phone, in `ink`. It says in one sentence what will happen and what is lost, and its buttons name the action. A destructive one starts with the focus on the safe button | It slides in along the grid and pushes a full-screen block of `field` before it; no dimming, no fade |
| Share | Before: one sentence and "Start sharing". Starting, with "Cancel". Refused: the reason, and "Start sharing" again. Live: the QR code, black on white in both modes, the link, "Copy link", Live or Reconnecting, and "Stop sharing" with "Stopping ends this link for good." Stopping, while the server has not heard of it | The QR code builds up row by row; on stopping it leaves the same way |
| Message | A block at the bottom left for 5 seconds; errors stay until dismissed | Slides in from the left edge and out again |
| Shared page without standings | Connecting, sharing ended, not live, full: a heading in the largest type that fits, and one sentence, flush left | The heading rolls from one state to the next |

**First visit.** The Scoreboard with two columns, "Player 1" and "Player 2", both 0, and one main button in the navbar's place, "Enter scores", which leads to the Table. The button stays until the match holds a score, and then gives way to the navbar; the shared page never has it. On the Table one line under the grid names the next step and leaves after the first settle.

**Keyboard on the Table.** Arrows move between cells. Enter goes to the next player, and after the last one to the first row of the next round. Tab leaves the scores. Escape restores the value before the edit.

### The cursor

With a mouse or a trackpad the application has a cursor of its own: a "+", 24 px in all, two arms 3 px thick with square ends. Its point is the centre, where they cross. Over whatever can be triggered it becomes an "×".

| Where | Form |
| --- | --- |
| At rest | "+" |
| Over anything that can be clicked | It turns 45 degrees clockwise into "×" and takes the accent; back to "+" it turns the other way |
| Pressed | The arms draw in to 60% of their length, and return on release |
| Over a column of the Scoreboard | "+", its level arm longer by as much as the column widens, 48 px more at most |
| Over a text field or a score | The level arm draws in; the upright one stays as a caret |
| Over something disabled | The upright arm draws in; a "−" stays |

Its colour is `ink`; on `ink` it is `field`, and on the accent it is black in every form. The arms carry an edge of 2 px in the opposite colour, so the cursor is never lost on the large letters. It stays exactly on the pointer, without easing or delay: only its form moves, in `quick`. The system's own cursor stays on touch screens, in forced colours, and whenever the drawn one is not running.

## Motion

| Token | Value | Use |
| --- | --- | --- |
| `quick` | 140 ms, `cubic-bezier(0.3, 0, 0, 1)` | Cursor, frames, presses, letters of a control |
| `step` | 300 ms, `cubic-bezier(0.8, 0, 0.1, 1)` | Blocks, panels, dialogs, the navbar |
| `travel` | 600 ms, `cubic-bezier(0.8, 0, 0.1, 1)` | Columns changing places and width, the change of window |

- Movement is horizontal or vertical, never both at once and never diagonal. No bounce, no spring, no slow fade.
- **Figures roll:** a digit leaves upwards when the number grows and downwards when it falls, each digit on its own, the last one first.
- **Letters widen:** what becomes active gains width and weight on the variable axes; what stops being active gives them back.
- A settle lasts at most 1.8 seconds. A new settle during it sends the running one to its end at once.
- Input is taken from the first frame of any animation.
- **Reduced motion:** nothing travels, rolls, or widens step by step; states change at once with a 150 ms fade, the finale becomes its last picture, and the cursor changes form without movement.

## Effects

| Effect | What the visitor sees | Where it is used | Settings | Tablet and phone |
| --- | --- | --- | --- | --- |
| Column rise + letter roll | The columns rise from the bottom edge one after another; the names roll in letter by letter and the totals roll up | First view of the Scoreboard, and a viewer opening a link | `travel`, 60 ms apart. The columns are painted before it, so it delays nothing | The same |
| Overtake (figure roll + column pass) | All totals roll to their new value. Then every climbing column lifts out of the row, slides left in front of the columns it passes, and sets down in its place, while the passed ones step right | Scoreboard, at every settle | Roll 500 ms, pass `travel`, the longest climb starts first | The same |
| Leader takeover | The accent leaves the old leader's column as one solid block, crosses to the new leader's, and fills it; that column widens and its letters widen with it, while the old one narrows back | Scoreboard, after the pass | `travel`, starting with the last third of the pass | The same; on the phone the letters change width in one step under the block |
| Column response | The column under the pointer or the finger widens by a quarter and its letters widen; the others give way evenly, their letters narrowing where they have no room to spare; it returns by itself. A row that scrolls sideways does not respond | Scoreboard | `step`; with a finger it returns after 1.5 seconds | By touch |
| Change of window | The Scoreboard's columns narrow and turn into the Table's rows by leaving through the left edge, while the Table's panels enter from the right, each on its own grid step; the other way round on the way back | Navbar | `travel`, 40 ms apart | The same, with the one panel in view |
| Half turn | The logo turns by 180 degrees and stands as before | Navbar, at every change of window; the bar of the shared page, at every press | `step`, clockwise to the Table and back again | The same |
| Row settle | Rows step to their new places, and the leader's rank cell fills with the accent | Table, at every settle | `step` | The same |
| Column in, column out | A new player's column opens at its place and pushes the others aside; a removed one closes | Both windows | `step` | The same |
| Champion's poster | From the last rank up, the columns drop through the bottom edge, faster and faster. The last two stand for a moment. The champion's column sweeps the screen in the accent. The name appears in rows from the top to the bottom edge, each row at another width of the typeface, on another step of the accent, and sliding against its neighbours; then the rows run together into one name, as large as the screen allows, with the total rolling up beside it. The final standings step in along the bottom edge | Scoreboard, when a match ends | 5 seconds with 6 players, never over 7; the hold is 600 ms. The rows open from alternating sides and their lines slide at 0.4 of a row's height a second. Joint champions take turns in the rows and end in equal bands. Any key or tap skips to the last picture, which stays until the match is reopened or replaced; hiding the window, or turning or resizing the screen, goes to it too. A viewer who was watching sees the finale also when the connection returns after the end; one who opens the link later sees the last picture | The same; on the phone the rows run up the screen, like the names on the columns, and the standings take the lower half |

## Accessibility

- WCAG 2.2 level AA, in both theme modes.
- Everything works with a keyboard alone. The focus ring is 3 px in the colour of the surrounding text with a 2 px gap. The navbar rises when the focus enters it.
- The Scoreboard is an ordered list to a screen reader, with names read as words, not as turned letters. The Table is a real table with row and column headers, and each score field is named by its player and round: "Raka, round 7".
- A settle is announced once, politely: "Dina leads with 45. Raka 30. Bimo 0." The end likewise: "Final. Dina wins with 145. Raka 130."
- The leader is marked by width, weight, place, and the word "Leader" or "Champion" for a screen reader, not only by colour.
- Targets are at least 44 px on a touch screen. No area flashes more than twice in a second. Letters that pass while the finale's rows run together may change a small spot more often, far below the area that WCAG 2.3.1 allows.
- The page can be zoomed to 200% without losing a function; the Scoreboard then scrolls sideways.

## Voice and Tone

A timetable that is on everybody's side: short, exact, sentence case. No exclamation marks, no jokes at a player's cost, no blame for a mistake.

| Moment | Right | Wrong |
| --- | --- | --- |
| First visit, on the Table | "Name your players, then enter round 1." | "Welcome to Salip! Let's get started!" |
| Removing a player | "Remove Raka and 6 scores?" | "Are you sure?" |
| Ending the match | "End the match? Scores are locked, and you can reopen it." | "This action will finalize the session." |
| Starting a new match | "Start a new match? The scores of this one are lost." With no score yet: "The players of this one are lost." | "Reset all data?" |
| Sharing | "Anyone with this link can watch. Only you can edit." | "Broadcast room created successfully" |
| Limit reached | "Sharing is full right now. Your match keeps going here; try again in a few minutes." | "Error 503" |
| Link that ended | "Sharing ended. Ask the scorekeeper for a new link." | "Room not found" |
| Import failed | "Row 9: "abc" is not a score. Nothing was changed." | "Invalid file" |
