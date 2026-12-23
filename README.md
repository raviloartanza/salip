# Salip

## About

Salip keeps the score of any match played for points, from a card game among friends to a class quiz, and shows the standings as a poster that moves with every round. One person enters the scores round by round; totals, ranks, and the leader follow by themselves, on the same device or on a second screen opened from a link. It runs in the browser, without an account, and the match stays on your own device.

## Install

Node.js 26. The commands are in the Commands table of [CLAUDE.md](CLAUDE.md).

## Usage

Production: `https://salip.piloo.site` (from the first release on).

1. **Scoreboard**, the main window: every player is a column with rank, name, and total, the leader first. "Enter scores" leads to the Table, and the small bar at the bottom switches between the two.
2. **Table:** name the players and enter each round. The order changes when you leave a round. Beside it, **Match** holds the win rule, the number of rounds, End match, New match, and the CSV file, and **Display** the theme, fullscreen, and Share.
3. **Share** shows the Scoreboard on another device, from a link or a QR code. Whoever has the link can watch, and only your device can edit. "Stop sharing" ends the link at once.
4. **End match** plays the finale and locks the scores. A match can be reopened.
5. **Export CSV** keeps a match for later; **Import CSV** brings it back. The match on your device is replaced by the next one, and clearing the browser's data removes it.

## Documentation

| Document | Contents |
| --- | --- |
| [PRD](docs/PRD.md) | What is built and why |
| [Architecture](docs/ARCHITECTURE.md) | How the application is built |
| [Design](DESIGN.md) | Brand identity and design system |
| [Security](docs/SECURITY.md) | What is protected and how |
| [Glossary](GLOSSARY.md) | Terms used in this project |

## License

The code, the documents, and the content are under the MIT License: see [LICENSE](LICENSE).

The name of the application and its logo, in every file and form that carries them, are not covered by that license. All rights in them are reserved by Ravilo Artanza Divanil.
