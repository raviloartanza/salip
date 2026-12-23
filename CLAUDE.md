# Salip

This repository is one project of the Piloo workspace. The workflow, commits and branches, checks, and file ownership are defined in the workspace `CLAUDE.md` two folders up and apply here unchanged. This file holds only what is specific to this codebase.

The project documents: [README.md](README.md), [docs/PRD.md](docs/PRD.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [DESIGN.md](DESIGN.md), [docs/SECURITY.md](docs/SECURITY.md), [GLOSSARY.md](GLOSSARY.md).

## Commands

The workspace standard (`STACK.md`, Project conventions). The Tech Lead changes a row only when this project differs.

| Purpose | Command |
| --- | --- |
| Install | `npm ci` |
| Run locally | `npm run dev` |
| Test | `npm test` |
| End-to-end test | `npm run test:e2e` |
| Performance test | `npm run test:perf` |
| Lint | `npm run lint` |
| Typecheck | `npm run typecheck` |
| Build | `npm run build` |
| Renew the icons, after replacing a logo file in `public/logo/` | `npm run icons` |
| Load test of the relay (NFR-05), after `npm run build` | `node scripts/load-shares.mjs` |

`test:e2e` and `test:perf` serve the standalone build on port 3210 (`scripts/serve-build.mjs`; `test:perf` through `scripts/serve-shared.mjs`, which also starts one share to measure), so run `npm run build` first.

## Code conventions

- **Vocabulary.** Names in code are the terms of `GLOSSARY.md`: `settle`, `standings`, `winRule`, `operator`, `viewer`. Rounds are numbered from 1 in names, labels, and messages, and indexed from 0 only inside an array.
- **Boundaries.** The folders and what each must not do are in `docs/ARCHITECTURE.md` (Components). `src/match` imports nothing from React, Next.js, or another folder; `src/csv` imports `src/match` only. `src/relay` is the only server code besides the route handlers, which stay thin: check the limits, call the relay, map the result to a status.
- **One place to compute.** Totals, ranks, and standings come from `src/match` only. A component that needs one takes it from a snapshot.
- **Changes to a match** are functions from a match to a new match, never mutations.
- **Expected failures are values.** Validation, CSV import, and the relay return a result the caller must handle; an exception means a bug.
- **Time and randomness** are passed in where a test needs to control them.
- **Motion** from one snapshot to the next is started only in `src/motion`, from the snapshot before and after, inside `useGSAP`. What needs no library (the block rise, the change of window, the drag of the toggle, the flaps, the cursor, the states of controls) is played by the stylesheet or the browser's own animations, with its script, where it needs one, in `src/motion`. A component never animates by itself beyond a CSS transition with a token of `DESIGN.md` (Motion).
- **Styling** uses the tokens of `DESIGN.md`, defined once in `src/app/globals.css`. No colour, duration, or easing is written in a component.
- **Comments** say why, not what.

## Agent skills

### Domain docs

Single-context: one `GLOSSARY.md` at the repository root. See `docs/agents/domain.md`.
