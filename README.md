# Gym App

A phone-first progress tracker for Push / Pull / Legs gym training in kg, and (since 1.1) for calisthenics. One person per phone, mostly unplanned logging. It is an installable web app (PWA): everything is stored on the phone and it works offline. Nothing is uploaded, except the optional Coach's text summary when you turn the Coach on and ask for a review.

**Version 1.1.** What it does:
- **Log fast:** pick a day, tick exercises, log sets in a few taps, rest timer, left/right sets, warm-ups sorted automatically, swap a taken machine, a picture of the machine and of the movement on every exercise, a how-to video link.
- **See progress:** charts and records per exercise, a body map of what you feel and what hurts, heat maps, push/pull balance, body weight with a goal band, a PR wall, a monthly recap and progress photos.
- **Get advice:** a target for every exercise with a "Why?", and plateau, safety and weekly findings from a rule engine you can dismiss.
- **Optional Coach (M11):** a short daily AI review from Google Gemini, off by default, text only (never photos), shown with the exact data it sends. The Gemini key lives only in a Netlify server function. See `docs/COACH.md`.
- **Own your data:** JSON backup and restore, CSV export, photo zip, Delete everything.

## Calisthenics (1.1)
Settings → Training mode: Gym, Calisthenics or Both. Calisthenics adds:
- **Ladders:** 19 progressions from easy to hard (push-ups, pull-ups, squats, handstand, front lever and more). The app works out your step from what you log and tells you when to move up or step down.
- **Plans:** pick a goal, days and minutes; the plan follows your ladders and your equipment, in 4-week blocks with a deload week.
- **Level test**, hold timer, EMOM / AMRAP / Tabata timers, warm-ups, greasing the groove, a skill tree, drawings of every exercise, a glossary, and calisthenics on Progress, the weekly report and the recap.

The plain-words guide for the person training is **`docs/calisthenics/USER-GUIDE.md`**. The spec and the logic are in `docs/calisthenics/`.

## Sharing it with friends
Send them the link of your deployed app. They open it on their phone and install it (Add to Home Screen). Their data lives only on their phone: they see none of yours, you see none of theirs, and a fresh install starts empty with the welcome screens. The Coach stays yours: without the passcode it shows as "private to the app owner" and the app never calls it.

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
| `npm run check:secrets` | Fails if the repo or `dist/` contains an API key or the Coach passcode |
| `npm run preview -- --port 4173` | Serve the production build |
| `npm run e2e` | Browser walkthrough at phone size (Chrome and the preview server needed). `SCHEME=light` for light mode |

More checks (contrast, accessibility, offline, speed with 750 gym and 250 calisthenics workouts, the calisthenics screen pass, Lighthouse) are listed in `docs/DEPLOY.md`.

## Put it on your phone
See **`docs/DEPLOY.md`**: build, deploy to Netlify with the CLI (needed for the Coach) or host `dist` on any free https host, install, and move your data safely.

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
netlify/        the Coach's server function (functions/coach.mts) and its parts (lib/)
tests/          vitest tests
scripts/        walkthrough, contact sheets, speed, contrast, accessibility and offline checks
docs/           build spec, logic doc, progress log, deployment guide, Coach (COACH.md), calisthenics/ (spec, logic, code map, user guide)
```

## Working on it with Claude Code
Read `CLAUDE.md` (the rules) and `docs/CLAUDE-CODE-GUIDE.md`. Give it one milestone or change at a time; `docs/PROGRESS.md` is the log.
