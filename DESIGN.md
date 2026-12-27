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

Supplied by the PO: `salip_black.svg` on light backgrounds, `salip_white.svg` on dark ones. It looks the same after half a turn, and the toggle uses that (Effects, Half turn). Its 45-degree cuts belong to the logo alone. The only other things that ever stand at that angle are the "×" of the cursor and, in the icons, the "×" and the heads of the arrows.

Icon background: the accent, `oklch(0.643 0.244 32)`, with `salip_black.svg` on it, in both theme modes.

### Page titles

The category is "Live Scoreboard": the application is titled `Salip | Live Scoreboard`, the shared page `Scoreboard | Salip`.

## Theme and Art Direction

### Theme

**Classic Swiss Kinetic.** The International Typographic Style of the 1950s and 1960s, set in motion. A strict grid, everything flush left, one sans-serif family, three flat colours in large solid blocks, and type so large that it is the picture. Kinetic means that this order is alive: letters gain width and weight, figures flip like a station board, and blocks travel along the grid. What the hand touches has soft corners; the poster has none.

### Art Direction

**The Scoreboard is a poster of equal blocks.** Each place in the standings is a standing block over the whole height, all of one width: the leader's in the accent, the others black and white in turn. On each block stands one line of type, turned a quarter to the left: a small rank, the name as large as the block allows, and a large total at the top end. The blocks stand still. When a round settles, the players change blocks in front of the reader's eyes.

**The Table is a station board.** One large black board with bold white type, solid and without lines; in dark mode the two change places. Each score is a flap that flips when it changes. The leader's row and the round being filled are full planes of the accent. The line on a block of the Scoreboard and the row on the board are the same line, once standing and once lying: rank, name, total. That is how one window turns into the other.

What it looks to: classic Swiss posters, [the same posters set in motion](https://www.webdesignerdepot.com/2016/01/swiss-in-css-animating-the-international-typographic-style/), and the split-flap departure boards of railway stations.

What it is not: large empty planes with thin outlines, diagonal cuts, stripes, corner brackets, small monospaced labels, capitals with wide spacing, gradients, shadows, glass, glow, texture, imitated metal or plastic, and any ornament that carries no information. No grey.

## Design Principles

1. **Type is the image, on solid ground.** Before adding anything, make the type larger; before drawing an outline, fill the block.
2. **The grid is the only path.** Everything stands on it and moves along it.
3. **The accent is news, in large planes.** It marks the leader, the round being filled, what is chosen, and the one main action.
4. **One place for one thing.** Few controls, grouped under a name that says what they are for, each showing its present value. One accent button in the window, never two.
5. **Every component moves, by one rule.** A control that changes state shows it in form, not only in colour.
6. **Entering a score is never delayed.** Motion runs behind the hand, not in front of it.
7. **Undo instead of asking.** What can be taken back happens at once.

## Color

Three colours: a neutral field, a second for type, blocks, and the board, and the accent. On the Table they stand in the proportion 60, 30, 10. On the Scoreboard the equal blocks set the proportion. No other hue and no grey.

| Token | Light mode | Dark mode | Use |
| --- | --- | --- | --- |
| `field` | White `oklch(0.93 0.012 85)` | Black `oklch(0.17 0.008 50)` | The page, every second block of the Scoreboard, cards |
| `ink` | Black `oklch(0.17 0.008 50)` | White `oklch(0.93 0.012 85)` | Type on `field`, the other blocks, the board, the bar, the toggle, the score pad. On it, type is `field` |
| `accent` | `oklch(0.643 0.244 32)` | The same | The leader's block and row, the round being filled, the chosen option, the main button. On it, type is black in both modes |

White and black are the workspace's and never change. The accent is a base colour with flat steps, never a smooth gradient: `accent-press` `oklch(0.72 0.17 32)` while pressed, lighter so that black type on it keeps its contrast, and `accent-text` for text and icons under 24 px, `oklch(0.52 0.198 32)` on white and the base on black, because the base has a contrast of 3.03:1 on white and is allowed there only for large type and blocks. In the finale the rows run through all steps, from the lightest at the top to `oklch(0.52 0.198 32)` at the bottom.

What another design does with grey is done with weight: secondary text is weight 400 beside 700, a placeholder is weight 300, a disabled control loses its block and keeps its word in weight 300.

**Theme mode:** light or dark. A first visit is light, whatever the device prefers.

## Typography

One family: **Archivo**, variable, width 62 to 125, weight 100 to 900. The application's name alone is set in Antonio 700, as the workspace asks, in the case "Salip".

| Role | Setting |
| --- | --- |
| Name on a block | Weight 800, width 100. As typed, no capitals forced. Its size is 1 |
| Total on a block | Weight 700, tabular figures, 0.72 of the name |
| Rank on a block | Weight 700, 0.36 of the name, never under 16 px |
| Name and total on the board | Weight 700, 40% of the row's height, 20 to 56 px |
| Score on the board | Weight 600, tabular figures, 32% of the row's height, 18 to 44 px. A negative one has the minus sign, not a hyphen, like the total |
| Main button, toggle, names of the bar's parts | Weight 700, 16 px, sentence case |
| Text, values in the bar | Weight 400, 16 px; 14 px under a total and in the bar on the phone |

Line height is 1.4 for text and 0.9 for large type. Input text is never below 16 px, because Safari on the iPhone zooms into smaller fields. Letters outside Latin fall back to the system's sans serif.

**Sizing the line on a block.** All names share one size, the leader's too, and so do all totals and all ranks. It is the largest at which the letters fill 78% of the block's width while the longest line still fits the height with its name narrowed to width 62, and never less than the size at which the letters fill 45% of the block's width, or an eighth of the height, whichever is smaller. A name takes its own width of the typeface, 100 where it fits and down to 62 where it does not; one that is still too long ends in an ellipsis. A total narrows to width 62 before anything shrinks.

**Names and figures on the board.** All names on the board share one size. Where one is too long, it is narrowed down to width 62 first; where that is not enough, all go smaller together, down to 28 px on the laptop and the tablet and 20 px on the phone; only then is it cut. With a mouse, the size leaves room for the button that removes a player. A rank on the phone is no larger than the names. A score of five characters or more and a total of six or more are set at width 62, smaller where their column asks. Where letters are narrowed, the space between two words stays wide enough to be seen as one.

## Layout and Spacing

Spacing in steps of 8 px. No shadows.

**Corners.** 12 px on what stands alone: the bar, the board, cards, the toggle, buttons, messages, the score pad. 8 px on what lies inside such a block, 6 px on a flap, so that nested corners run parallel. The blocks of the Scoreboard and the finale have square corners and reach the edges of the screen.

### The Scoreboard

- Nothing but the blocks, edge to edge, over the whole height. No header, no lines, nothing that can be pressed, and nothing that answers a pointer or a finger.
- **Blocks:** at most 8, all of one width, whoever leads. The places belong to the blocks: rank 1 at the far left, then on to the right. The leader's block is the accent; the others follow their place, `ink` at the even ones and `field` at the odd ones. Joint leaders each stand on the accent, parted by a 2 px black line. Without a score there is no rank and no accent: the blocks alternate from `field` on.
- **The line** on a block reads from the bottom up on one baseline: rank, name, total. The ranks start level above the zone of the toggle, and the totals end level 16 px under the top edge.
- The lowest 64 px stay free of type, for the toggle.

It is the same on the laptop, the tablet, and the phone: only the sizes follow the width.

### The toggle

Two words with the logo between them, `Scoreboard`, logo, `Table`, on one `ink` block 48 px high with a 2 px edge in `field`, so it stands out from any block behind it. Bottom centre, on every device, in both windows. The accent block lies under the word of the window in view. That word takes width 100 of the typeface, the other 90. Beside it, 8 px to the right, stands the **fullscreen button**, a block of the same height with one icon: out of fullscreen it enters, in fullscreen it leaves.

It is made to be handled:

- **Pressed,** either word changes the window.
- **Dragged,** the accent block follows the finger or the mouse, the logo turns with it, half a turn from end to end, and the window behind follows step by step, so the other one can be looked into and left again. Let go, it falls to the nearer side, or to the side it was thrown to.
- **Before the press** it already answers: as a pointer comes near a word, or a finger rests on it, the accent block stretches up to 12 px towards it and the word's letters widen.
- **At rest** on the Scoreboard, after 3 seconds without a key or a movement of the pointer, it draws together into the logo alone, a block of 48 px, and the fullscreen button leaves with it. A movement of the mouse, a key, the focus, or a touch of the logo opens it again. On the Table it stays open.

### The Table

From the top: the bar, the board, the toggle. Margins are 24 px on the laptop, 16 px on the tablet, 8 px on the phone, and the gap between the bar and the board is 8 px.

**The bar** is one `ink` block, 56 px high, with three parts. Each has a name in weight 700 and its present value beside it in weight 400, on the phone under it. A press opens the part's card.

| Part | Value it shows | Its card holds |
| --- | --- | --- |
| **Match** | "Highest wins, 10 rounds"; on the phone "Highest, 10"; after the end "Ended" | Win rule, rounds, Reopen after the end, New match with "Same players" and "Empty", Export CSV, Import CSV |
| **Share** | "Off", "Live", "Reconnecting" | Sharing, with the link and the QR code (Interface Components, Share) |
| **Settings** | "Light" or "Dark" | Theme mode, "Show the Scoreboard after each round", and the link "Report a problem" |

At its right end stand Undo, an icon button, and the **main button**, the only accent button of the window. It follows the match: "End match" once there is a score, "Play again" after the end, and none before the first score. On the phone these two stand in a row of their own under the board. While the score pad is open on an upright phone, the pad takes their place; "Done" brings them back.

**The board** is one `ink` block and fills the space between the bar and the toggle. The rows share its height, 56 px at least and 160 px at most, and the type grows with them, so few players give large rows. No lines: rows and rounds are held by the type and by the accent's planes.

- **A row** holds the rank, the name, the scores, and the total. Under the total stands the distance in weight 400: "15 behind", and for a leader "Leader", after the end "Champion".
- **A score** is a flap: bold figures in `field`, whole at rest, so that no digit can be taken for another. The hinge crosses them only while they flip. Where the flap has a colour of its own, its hinge shows as a notch at the left and the right edge, 6 px long and 2 px high, in the colour behind it. An empty score is a line, 24 px long and 2 px high, in `field`.
- **The leader's row** is a full plane of the accent with black type.
- **The round being filled** is a full plane of the accent from its number down to the last row. The score being typed is a flap in `field` in it, with figures in `ink`, a size larger, and a caret.
- **The best score of a round** under the win rule stands on a flap in `field` with figures in `ink`, on every row that reached it. A round gets its mark when it settles and every player has a score; while a round is being filled, its mark rests.
- **The last row** is the one for a new player: "Add player" in weight 300. Whoever types a name there and confirms has a new player, and the next empty row is ready. With 8 players there is none.

| | Laptop | Tablet | Phone |
| --- | --- | --- | --- |
| Rounds in view | They share the width, 72 px at least; 10 fit on 1440 px | As many as fit at 72 px | One, large |
| Rank, name, total | 72, 280, 168 px | 56, 184, 128 px | 40 px, what is left, 96 px |
| Another round | Scrolls sideways, a round at a time | The same | A swipe, or the arrows beside "Round 3 of 10" at the head of the board |
| Entering scores | Keyboard | Score pad docked at the bottom, over the toggle | The same as the tablet |

Rank, name, and total stay in place while the rounds move. The score pad follows the input, not the width: it appears for a touch and stays away for a keyboard. On a phone held sideways the bar is 44 px high and holds Undo and the main button too, and the score pad stands in two rows. When the device turns, or the width changes so that another number of rounds fits, the round in play, or the one being written, is brought into view.

**After the last score of a round** is confirmed, the Scoreboard comes into view by itself and plays the settle. Confirmed means Enter, the pad's "Next" or "Done", or a move to a score of another round. Back on the Table the next round is in view, with its first empty score ready to be typed. Settings turns this off; then the Table stays, and the settle plays there.

### The shared page

The same Scoreboard, for watching. Where the application has its toggle, it has a block of the same form with the logo, a button that changes between light and dark, and the fullscreen button. It draws together into the logo in the same way, and the logo makes half a turn at every press. The only word that may appear beside the standings is "Reconnecting", while the connection is down: the block then stays open and holds it. Opened from the home screen it also holds "Back".

In fullscreen and in the clean view nothing changes in either window but the browser's bars.

## Interface Components

Every component is made for Salip from the same few things: solid blocks, large type, and the bars of the cursor. Each has a form for each state and one motion between them. Blocks, not outlines.

| Component | Form and states | Its motion |
| --- | --- | --- |
| Toggle | Layout and Spacing, The toggle | The accent block slides or follows the hand while the letters gain and lose width and the logo turns |
| Main button | An accent block, black type, an arrow at its right end | Under the pointer the arrow travels to the edge and the letters widen; pressed, the block gives 2 px. When its word changes, the old one leaves upwards and the new one comes from below |
| Button in a card | An `ink` block on the card, type in `field`; a second, lesser one beside it has no block and a 2 px rule under its word | Under the pointer the block widens by 4 px to each side and the letters widen; the rule draws from left to right |
| Icon button | 44 px target, an icon of about 20 px (Icons), always with an accessible name | The icon moves in the direction of its meaning: down for export, up for import, half a turn back for Undo; the arrows of fullscreen turn outwards and inwards |
| Part of the bar | Its name and value; open, it is an accent block | The accent rises from its lower edge; a value that changes flips |
| Card | `field` with a 2 px `ink` edge, under its part, over the board; on the phone from the bottom edge, as wide as the screen. One is open at a time. A press beside it, Escape, or its part closes it | It unfolds from its part, and its contents step in 30 ms apart; it folds back the same way |
| Choice (win rule, theme mode) | Words side by side in one `ink` block; the chosen one on the accent | The accent block slides to the choice, and can be dragged like the toggle |
| Switch | A short `ink` track with a square knob; on, the knob is the accent | The knob slides, and its corners follow the track |
| Stepper for rounds | Minus, the number at 40 px, plus, in one `ink` block; the number can be typed | The figure flips; the board's rounds open or close at the same moment |
| Score | Empty, filled, best, being typed, locked, invalid (keeps the old value and says why) | What is typed stands at once. When it is confirmed its figures flip one after another, 40 ms apart, and the open flap jumps on to the next score |
| Name | The name itself; being typed, it stands on a flap in `field` | The flap opens from left to right |
| Remove player | An icon button at the end of the name, shown while the name is being typed and, with a mouse, while the pointer is on the row. The only player has none | The row flips shut and the others move up |
| Score pad | Digits, `±`, delete, Next (accent), Done, on `ink`, each key a block. `±` works before or after the digits. Next goes to the next player, and after the last player to the next round | It rises from the bottom edge; a pressed key fills with the accent and gives 2 px |
| Confirmation | Only "End match" asks. A card that opens from the main button: one sentence, "End match", and "Keep playing" | Like a card |
| Message | An `ink` block at the bottom left for 5 seconds, with "Undo" where something was removed or replaced, and "Copy as text" after an export; errors stay until dismissed. It stands above the line under the board that names the next step, and under the bar while the score pad is open | It slides in from the left edge and out again |
| Share | Before: one sentence and "Start sharing". Starting, with "Cancel". Refused: the reason, and "Start sharing" again. Live: the QR code, black on white in both modes, the link, "Copy link", and "Stop sharing" with "Stopping ends this link for good." Stopping, while the server has not heard of it | The QR code builds up row by row; on stopping it leaves the same way |
| Shared page without standings | Connecting, sharing ended, not live, full: a heading in the largest type that fits, and one sentence, flush left | The heading rolls from one state to the next |
| No page at an address, or an error that stops the application | Built like the shared page without standings, with one button. "No page here." with "Open Salip". "Salip stopped." with "Your match is saved on this device." and "Load again"; on the shared page the sentence is "Load the page again to see the standings." | The heading rolls in |
| Scrollbar, on the board, in a card, and wherever the page scrolls | A thin bar in the colour of the type around it, without a track | None |

On a touch screen a press shows the control's own pressed form and never the grey flash of the browser. What the device itself draws, its keyboard and its file picker, stays as it is.

**First visit.** The Scoreboard with two blocks, "Player 1" and "Player 2", both 0. The toggle stays open until the match holds a score, and the word "Table" calls: its letters widen and narrow three times within 5 seconds, and again after each new movement. On the Table one line under the board names the next step and leaves after the first settle.

**Keyboard on the Table.** Arrows move between scores. Enter goes to the next player, and after the last one to the first row of the next round. Tab leaves the scores. Escape restores the value before the edit. Ctrl or Cmd with Z undoes the last change, unless a value is being typed.

### Icons

Drawn for Salip; no icon set is used. All are cut from the bars of the cursor: 3 px thick, square ends, sharp joins, on the grid, the way the signs of a railway station are. What stands for a thing is a solid shape, never an outline. Level and upright edges lie on whole pixels, so an icon is as crisp as the type beside it, and it takes that type's colour.

| Icon | Form |
| --- | --- |
| Plus, minus, "×" (more and fewer rounds, close, remove) | The arms of the cursor |
| Arrow (main button, "Back to Salip") | A shaft and a head of two bars that meet at a right angle in a sharp point |
| Previous and next round | The head of the arrow alone |
| Export, import | The arrow down onto a level bar, and up from it |
| Undo | The arrow to the left, whose shaft turns back below it in two right angles, along the grid and without a curve |
| Fullscreen | Two solid triangles in opposite corners, pointing outwards; to leave, pointing inwards |
| Copy | Two solid blocks, the front one parted from the other by a gap of 2 px |
| Delete, on the score pad | A solid block that ends in a point to the left, with an "×" cut out of it |
| Light, dark | A solid disc with eight short bars around it, and a solid crescent: the only round forms |

No logo of another brand is shown.

### The cursor

With a mouse or a trackpad the application has a cursor of its own, the same in both windows, in every place, and in both theme modes: a "+", 24 px in all, two black arms 3 px thick with square ends and a white edge of 2 px, so it is never lost on any of the three colours. Its point is the centre, where they cross.

It has two forms and no others. Over whatever can be pressed or typed into it turns 45 degrees into "×", and back again over everything else. While the button is down the arms draw in to 60% of their length.

It stays exactly on the pointer, without easing or delay: only its form moves, in `quick`. It leaves while a key is typed and, on the Scoreboard, when the toggle draws together; the next movement brings it back. The system's own cursor stays on touch screens, in forced colours, and whenever the drawn one is not running.

## Motion

| Token | Value | Use |
| --- | --- | --- |
| `quick` | 140 ms, `cubic-bezier(0.3, 0, 0, 1)` | Cursor, flaps, presses, letters of a control |
| `step` | 300 ms, `cubic-bezier(0.5, 0, 0, 1)` | Blocks, cards, the toggle, rows |
| `travel` | 600 ms, `cubic-bezier(0.5, 0, 0, 1)` | Players changing blocks, the change of window |

- **Force comes from form, not from time.** Movements start fast and stop hard, reach far, and overlap: the next one starts while the last is still running. What travels changes shape with its speed: letters narrow while they fly and widen as they stop.
- Movement is horizontal or vertical, never diagonal. The one turn is the quarter turn between standing and lying. No bounce, no spring, no slow fade.
- **Figures** flip on the board, on a level hinge, and roll on the blocks of the Scoreboard, along the line: each digit on its own, the last one first.
- A settle lasts at most 1.8 seconds. A new settle during it sends the running one to its end at once.
- Input is taken from the first frame of any animation.
- **Reduced motion:** nothing travels, flips, or widens step by step; states change at once with a 150 ms fade, the finale becomes its last picture, the cursor changes form without movement, and a drag of the toggle changes the window only when it is let go.

## Effects

| Effect | What the visitor sees | Where it is used | Settings | Tablet and phone |
| --- | --- | --- | --- | --- |
| Block rise + letter roll | The blocks rise from the bottom edge one after another; the lines run in along them letter by letter, and the totals roll up | First view of the Scoreboard, and a viewer opening a link | `travel`, 60 ms apart. The blocks are painted before it, so it delays nothing | The same |
| Overtake | All totals roll. Before they rest, every climbing player comes forward on a block of its own, a tenth larger than the others, and shoots left over them, its letters narrowed by the speed. As its edge reaches a player, that one is pushed to the next block with its letters pressed together, one after another, so a wave runs through the row. Where type crosses from one block to the next, it changes colour at the edge. The climber stops hard, its letters spring to full width, and its block becomes the one of its new place | Scoreboard, at every settle | Roll 500 ms; the pass starts at 250 ms and takes `travel`, the longest climb first; the wave follows at 40 ms a player | The same |
| Leader takeover | The climber lands on the accent: the accent fills its block from the bottom up in the moment it stops, and the old leader's type leaves the accent through the edge | Scoreboard, at the end of the pass | `step`, starting with the last third of the pass | The same |
| Change of window | The standing blocks lie down: each turns a quarter to the right about its lower end and becomes its player's row on the board, rank, name, and total keeping their order in the line, while the rounds flip open between them. The leader's block stays the accent all the way; the white ones take the board's black. The bar drops in from the top. On the way back the rows stand up | Toggle, pressed or dragged; the end of a round | `travel`, 30 ms apart from the leader on. A drag moves the same sequence to and fro | The same |
| Half turn | The logo turns by 180 degrees and stands as before | Toggle, at every change of window; the shared page, at every press | `step`, clockwise to the Table and back again; under the hand it follows the drag | The same |
| Flap | A figure falls over a level hinge in its middle and shows the next one | The board: scores, totals, ranks, the numbers of the bar and the stepper | `quick` a figure, 40 ms apart | The same |
| Row settle | The accent sweeps once from left to right through every row that got a score, the totals flip, and the climbing rows come forward, a little larger, and pass over the others to their new places; the leader's plane moves to the new leader | Board, at every settle that plays on the Table | Sweep and pass `step`, overlapping, in all 700 ms | The same |
| Player in, player out | A new player's block or row opens at its place and pushes the others aside; a removed one closes | Both windows | `step` | The same |
| Champion's poster | From the last rank up, the players drop with their blocks through the bottom edge, faster and faster. The last two stand for a moment. The champion's block sweeps the screen in the accent. The name appears in rows from the top to the bottom edge, each row at another width of the typeface, on another step of the accent, and sliding against its neighbours; then the rows run together into one name, as large as the screen allows, with the total rolling up beside it. The final standings step in along the bottom edge | Scoreboard, when a match ends | 5 seconds with 6 players, never over 7; the hold is 600 ms. The rows open from alternating sides and their lines slide at 0.4 of a row's height a second. Joint champions take turns in the rows and end in equal bands. Any key or tap skips to the last picture, which stays until the match is reopened or replaced; hiding the window, or turning or resizing the screen, goes to it too. A viewer who was watching sees the finale also when the connection returns after the end; one who opens the link later sees the last picture | The same; on the phone the rows run up the screen, like the lines on the blocks, and the standings take the lower half |

## Accessibility

- WCAG 2.2 level AA, in both theme modes.
- Everything works with a keyboard alone. The focus ring is 3 px in the colour of the surrounding text with a 2 px gap, and follows the corners. The toggle opens when the focus enters it, and everything a drag does, a press does too.
- The Scoreboard is an ordered list to a screen reader, with names read as words, not as turned letters. The board is a real table with row and column headers, and each score field is named by its player and round: "Raka, round 7". The best score of a round is named so too.
- A settle is announced once, politely: "Dina leads with 45. Raka 30. Bimo 0." The end likewise: "Final. Dina wins with 145. Raka 130."
- The leader is marked by place and rank and, on the board, by the word "Leader" or "Champion", not only by colour; a screen reader hears the word in both windows.
- Targets are at least 44 px on a touch screen. No area flashes more than twice in a second. Letters that pass while the finale's rows run together may change a small spot more often, far below the area that WCAG 2.3.1 allows.
- The page can be zoomed to 200% without losing a function; the Scoreboard then scrolls sideways.

## Voice and Tone

A timetable that is on everybody's side: short, exact, sentence case. No exclamation marks, no jokes at a player's cost, no blame for a mistake.

| Moment | Right | Wrong |
| --- | --- | --- |
| First visit, on the Table | "Name your players, then enter round 1." | "Welcome to Salip! Let's get started!" |
| A player was removed | "Raka and 6 scores removed." with "Undo" | "Are you sure?" |
| Ending the match | "End the match? Scores are locked, and you can reopen it." | "This action will finalize the session." |
| A new match has started | "New match with the same players." with "Undo" | "Reset all data?" |
| A press on a locked score | "The match has ended. Reopen it to change a score." with "Reopen" | "Error: read-only" |
| Sharing | "Anyone with this link can watch. Only you can edit." | "Broadcast room created successfully" |
| Limit reached | "Sharing is full right now. Your match keeps going here; try again in a few minutes." | "Error 503" |
| Link that ended | "Sharing ended. Ask the scorekeeper for a new link." | "Room not found" |
| Import failed | "Row 9: "abc" is not a score. Nothing was changed." | "Invalid file" |
