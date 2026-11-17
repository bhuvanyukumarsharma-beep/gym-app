# Gym App

A phone-first gym progress tracker for Push / Pull / Legs training in kg. One user, mostly unplanned logging. It is an installable web app (PWA): everything is stored on the phone, nothing is uploaded, and it works offline.

**Version 1.0.** What it does:
- **Log fast:** pick a day, tick exercises, log sets in a few taps, rest timer, left/right sets, warm-ups sorted automatically, swap a taken machine, a picture of the machine and of the movement on every exercise, a how-to video link.
- **See progress:** charts and records per exercise, a body map of what you feel and what hurts, heat maps, push/pull balance, body weight with a goal band, a PR wall, a monthly recap and progress photos.
- **Get advice:** a target for every exercise with a "Why?", and plateau, safety and weekly findings from a rule engine you can dismiss.
- **Own your data:** JSON backup and restore, CSV export, photo zip, Delete everything.

## Run it
You need Node.js 22 or newer.

```bash
npm install
npm run dev          # open the address it prints; it also prints a Network address for your phone
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server with live reload (Settings → Developer can load sample data here only) |
| `npm test` | Unit tests |
| `npm run typecheck` | TypeScript check |
| `npm run build` | Type check and production build into `dist/` |
| `npm run check:build` | Fails if developer-only code is in `dist/` |
| `npm run preview -- --port 4173` | Serve the production build |
| `npm run e2e` | Browser walkthrough at phone size (Chrome and the preview server needed). `SCHEME=light` for light mode |

More checks (contrast, accessibility, offline, speed with 750 workouts, Lighthouse) are listed in `docs/DEPLOY.md`.

## Put it on your phone
See **`docs/DEPLOY.md`**: build, host the `dist` folder on a free https host, install, and move your data safely.

## Folder map
```
src/
  screens/      one file per screen
  components/   shared pieces (equipment drawings, movement pictograms, body map, charts)
  state/        theme, backup and PWA helpers
  data/         Dexie database, repo (the only code that reads or writes it), hooks, seed, apparatus catalogue
  domain/       pure logic: calculations, rules, weekly report, records, recap, formatting (no React, no database)
  types/        shared types
  dev/          developer-only sample data (never in a production build)
tests/          vitest tests
scripts/        walkthrough, contact sheets, speed, contrast, accessibility and offline checks
docs/           build spec, logic doc, progress log, deployment guide
```

## Working on it with Claude Code
Read `CLAUDE.md` (the rules) and `docs/CLAUDE-CODE-GUIDE.md`. Give it one milestone or change at a time; `docs/PROGRESS.md` is the log.
