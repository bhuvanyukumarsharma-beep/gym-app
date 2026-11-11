# Gym App

A phone-first gym tracker for Push / Pull / Legs training in kg. Everything is stored on the phone; nothing is uploaded.

**What works now:** pick a day, tick exercises, log sets in a few taps, finish and see a summary, history, "Machine taken? Swap" with 3 alternatives, a picture of the machine on every exercise, how-to video link and form notes per exercise, dark mode that follows the phone, backup export and import.

**Still to build** (see `docs/build-spec.md`): calculations, body map, progress charts, suggestions, weekly analysis, progress photos, PR wall and monthly recap.

## Run it
You need Node.js 22 or newer.

```bash
npm install
npm run dev          # open the address it prints; it also prints a Network address for your phone
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server with live reload (`--host`, so a phone on the same Wi-Fi can open it) |
| `npm test` | Unit tests (domain logic, equipment catalogue, database) |
| `npm run typecheck` | TypeScript check |
| `npm run build` | Type check and production build into `dist/` |
| `npm run preview -- --port 4173` | Serve the production build |
| `npm run e2e` | Browser walkthrough at phone size; needs Chrome and the preview server running. It checks the app follows the phone's dark setting, then finishes in dark. For light, set `SCHEME=light` first (macOS/Linux: `SCHEME=light npm run e2e`; PowerShell: `$env:SCHEME='light'; npm run e2e`) |

## Folder map
```
src/
  screens/      one file per screen
  components/   shared pieces; equipment/ holds the machine drawings
  state/        theme store
  data/         Dexie database, repo (all reads and writes), hooks, seed loader, apparatus catalogue
  domain/       pure logic: e1RM, prefill, swap ranking, formatting, backup validation
  types/        shared types
tests/          vitest tests
scripts/        contact-sheet (see all drawings), e2e walkthrough, icon maker
docs/           build spec, logic doc, exercise seed
```

## Using it on a phone
Phones only install an app and keep its data safely when it is served over **https**. Opening the dev server over Wi-Fi is fine for trying it out, but see `docs/CLAUDE-CODE-GUIDE.md` (Part 6) for putting it online on a free host.

## Working on it with Claude Code
Read `docs/CLAUDE-CODE-GUIDE.md`. In short: open this folder in VS Code, start Claude Code in the terminal, and give it one milestone at a time. `CLAUDE.md` tells it the rules.
