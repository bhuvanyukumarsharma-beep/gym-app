# Gym App — progress log

Claude Code updates this file at the end of every session (see `docs/prompts/MASTER-PROMPT.md`, section 3.5). Tick items as they are finished and verified, not when started.

## Milestones

| # | Name | Status | Date finished | Tests after |
| --- | --- | --- | --- | --- |
| M0 | Skeleton, schema, seed, PWA | Done | 2026-11-11 | — |
| M1 | Logging core (first pass) + swap, equipment pictures, dark mode, how-to, form notes, backup | Done | 2026-11-11 | 53 |
| M1.5a | Choosing and starting | Done | 2026-11-11 | 120 (after fixes 2026-11-12) |
| M1.5b | Logging and finishing | Done | 2026-11-12 | 170 |
| M2 | Calculations and entry statistics | Done | 2026-11-12 | 227 |
| M3 | Body map: felt and pain | Done | 2026-11-12 | 296 |
| M4a | Progress views: charts, Exercises tab, exercise detail, Feed | Done | 2026-11-12 | 354 |
| M4b | Progress views: Muscles, Balance, Body weight, sample data, speed check | Done | 2026-11-12 | 389 |
| M5a | Loads and targets: My gym, `nextLoad`, `computeTarget` (P1–P5), target card, summary next time | Done | 2026-11-12 | 436 |
| M5b | Rule engine and suggestions: S1–S3, G1, G2, F1, I1, Home cards, S1 banner, dismiss | Done | 2026-11-12 | 479 |
| M6 | Weekly analysis, heat maps, body weight goal | Done | 2026-11-13 | 529 |
| M7 | Settings, safety and data tools | Done | 2026-11-13 | 570 |
| M8 | Progress photos, PR wall, monthly recap | Done | 2026-11-13 | 612 |
| M9 | Movement pictograms | Done | 2026-11-13 | 635 |
| M10 | Polish, performance and release | Done | 2026-11-13 | 636 |
| M11 | AI coach (Gemini): daily review | Done (real key untested) | 2026-11-18 | 720 |

### Calisthenics

Brief: `docs/prompts/CALISTHENICS-MASTER-PROMPT.md`. Spec and logic: `docs/calisthenics/`. Code map: `docs/calisthenics/CODE-MAP.md`.

| # | Milestone | Status | Date finished | Tests after |
| --- | --- | --- | --- | --- |
| C0 | Survey, foundations and data | Done | 2026-12-16 | 765 |
| C1 | Mode switch, library, picker and logging | Done (C1a and C1b) | 2026-12-16 | 827 |
| C2 | Ladders, prescriptions and the skill tree | Done (C2a and C2b) | 2026-12-17 | 915 |
| C3 | Level tests and placement | Done (C3a and C3b) | 2026-12-19 | 979 |
| C4 | Plans and onboarding | Done (C4a plans, C4b onboarding and plan editor) | 2026-12-20 | 1095 |
| C5 | Formats, timers, warm-ups and GTG | Done | 2026-12-20 | 1188 |
| C6 | Progress, records, feed, weekly report and recap | Done | 2026-12-20 | 1235 |
| C7 | Suggestion rules and safety | Done | 2026-12-21 | 1310 |
| C8 | Drawings, info sheets and glossary | Done | 2026-12-22 | 1356 |
| C9 | Coach for calisthenics and privacy for others | Done | 2026-12-22 | 1380 |
| C10 | Polish, performance, docs and release | Done (1.1.0) | 2026-12-23 | 1384 |

## Checklist

### M1.5a — Choosing and starting
- [x] Day discs: last done line, Suggested next badge, Same as last time, Other option
- [x] Stale workout dialog (6 hours)
- [x] Your usual (2 of last 4, median order, cross-day), Select usual
- [x] Picker sort (56-day frequency, last date, library order), row sub-line, collapsed groups
- [x] Custom exercises (create, edit, validate, machine picker), hide and unhide, Settings → Exercises section
- [x] Walkthrough extended; screenshots checked in light and dark

### M1.5b — Logging and finishing
- [x] Session: reorder, done state (`Entry.doneAt`)
- [x] Logger: set type chip, RIR chips, keypad, machine note, L/R for one-side exercises, Done · next exercise, set note, wake lock
- [x] Finish: auto warm-up rule, body weight prompt (`BodyLog`)
- [x] History: PR badge, edit past workout
- [x] Walkthrough extended; screenshots checked in light and dark

### M2 — Calculations and entry statistics
- [x] `domain/calc.ts`: load types, volume, e1RM, counted sets, entry stats, PR flags, effective sets, trend, body weight on a date
- [x] Stats computed on finish, recomputed on edit and delete, rebuilt after import
- [x] Summary and history badges read `prFlags`
- [x] Spec e1RM example passes (80.0, 79.2, 83.3)

### M3 — Body map
- [x] Shapes: 23 regions × 2 sides, 14 joints, front and back; coverage test
- [x] `BodyMap` modes: display, felt, pain, heatmap, select; zoom; list view; accessibility
- [x] Felt sheet after each exercise; pain sheet; safety message
- [x] Swap avoids recently painful joints
- [x] Muscle page; custom exercise form uses select mode

### M4 — Progress views
M4 was split in two (see decisions log). M4a:
- [x] Recharts wrappers; Progress tabs in the URL
- [x] Exercises list with sparkline and trend; exercise detail with chart, records, recent, how it feels, pain
- [x] Changes feed (`buildFeed`)
- [x] 750-session speed check for the feed, series and records (fixture in `tests/fixtures/big.ts`)

M4b:
- [x] Muscles heat map tab (`heatLevels`); Balance tab; Body weight tab with weigh-in and measurements
- [x] Home **+ Weigh-in** button with the 7-day average
- [x] Dev-only sample data (Settings, never in a production build; `npm run check:build` fails if it leaks)
- [x] Speed check for the Muscles, Balance and Body weight data; time each Progress tab with sample data (`scripts/sample-shots.mjs`)

### M5 — Suggestions
M5 was split in two (see decisions log). M5a:
- [x] Gym profile screen (Settings → My gym); `nextLoad` / `roundToAchievable` used by the logger + and − buttons
- [x] `computeTarget` (P1–P5, calibrating); spec examples and one test per decision row; property test that every weight is loadable
- [x] Target card and Why? sheet; pre-fill with targets; summary "Next time"

M5b:
- [x] Rule engine (`runRules`, `Rule`, `Finding`, `mergeSuggestions`), 17 rules registered (W1–W4, B1 wait for M6); `suggestions` rows stored and replaced per rule and target
- [x] S1–S3 (S3 lowers the target load), G1, G2 (with Start a deload week), F1, I1, P1–P5 as findings
- [x] Home suggestion cards (3 max, safety first); S1 banner on every screen; dismiss and 14-day snooze by fingerprint; amber dot on the Exercises list; run triggers (pain saved, finish, edit, delete, app opened, weekly bookkeeping)

### M6 — Weekly analysis
- [x] Profile and goal (`kv` key `profile`, Settings → Me and my goal)
- [x] W1–W4, B1 complete (G2 and the deload week were finished in M5b)
- [x] Weekly report `/report/:weekStart` with past weeks; Home in spec order with This week heat map, Last session, weigh-in, backup reminder
- [x] Goal band and weekly rate line on the Body weight tab; day picker hint (W1); W3 findings on the Balance tab
- [x] Felt and pain heat maps use real data (M4b); the recurring outline (3+ marks) is new

### M7 — Settings and safety
- [x] Settings regrouped: Appearance, Workout (adds rest timer length), Me, My gym, Exercises (adds changed rep ranges), Muscle targets, Count volume by what I feel, Your data, Storage, About, Danger zone
- [x] Muscle targets (`settings.targetOverrides`) used by the heat maps, report, Muscles and Balance tabs, muscle page and W1, W2, W4; rep range override per exercise with reset (info sheet and Settings)
- [x] Count volume by what I feel (off by default; exercises with 3+ edited felt maps)
- [x] Backup: restore shows counts and asks first, share sheet on phones else download, Home reminder with a Save a backup button after 7 days; sets.csv export; Rebuild statistics (equals incremental, tested)
- [x] Install card (browser prompt or iPhone hint, dismissal remembered); update card instead of silent updates; storage used of quota; error boundary with Go home and Save a backup

### M8 — Photos, records, recap
- [x] Dexie version 2 (`progressPhotos: 'id, date, pose'`) with a migration test from a populated version 1 database
- [x] Photo capture (camera or gallery, front and back camera), resize to 1280 px JPEG 0.8, editable date, body weight from the 7-day average, timeline, compare, delete, reminder card
- [x] Photo zip (`fflate`, lazy-loaded): Save photos and Restore photos; Delete everything deletes photos and says so
- [x] PR wall (Progress → Records) from the same stored `prFlags` as the summary badge; monthly recap (Progress → Recaps, `/recap/:yyyy-mm`, Home card from the 1st to the 7th)

### M9 — Movement pictograms
- [x] 43 patterns + `other` drawn by one figure engine (`components/movement/figure.ts`) and a table of poses (`patterns.tsx`); `MovementPictogram` with the end position solid, the start as a faint ghost, one arrow, and the primary muscles tinted with the day colour
- [x] "How it moves" tile beside the equipment on the exercise info sheet and in the logger
- [x] Custom exercises choose a movement in the form (`PatternPicker`); `iconKey` is now `${equipment}.${pattern}`
- [x] `npx tsx scripts/contact-sheet.tsx light|dark movement [columns]` renders all 44 (`ONLY=squat,lunge` shows some); catalogue test: every seed pattern has a pictogram and none are unused

### M10 — Polish and release
- [x] Performance with 750 workouts (`scripts/perf-big.mjs`, dev-only "Load 750 sessions"): every screen inside its target; History and Home total workouts from stored statistics, Home shares one read of the history, the Feed and History show the newest part first with "Show earlier…", the photo reminder reads only the newest date
- [x] Accessibility: `scripts/a11y.mjs` (names, headings, 44 px tap targets, focus, sheet) clean at 390 and 360 px in both themes; `scripts/check-contrast.mjs` for every colour pair (new `--on-ok` and `--amber` tokens); reduced motion was already honoured
- [x] Offline (`scripts/offline.mjs`); the How-to link says "needs a connection" when offline
- [x] Lighthouse (mobile, throttled): performance 93, accessibility 100, best practices 100, SEO 82 before description and robots.txt were added
- [x] Sub-path build (`BASE_PATH=/gym-app/`) passes the walkthrough
- [x] Version 1.0.0 shown in Settings → About; `docs/DEPLOY.md`, README and guide section 7 rewritten

### M11 — AI coach (Gemini)
- [x] Pure payload builder `buildCoachPayload` (caps 60 sets / 6 lifts / 14 pain / 10 findings, deterministic, dates only, no notes, no photos) and the shared payload and reply validators (`domain/coachSchema.ts`)
- [x] Server function `netlify/functions/coach.mts`: POST + JSON only, same-origin, passcode in constant time, 40 KB, validation, daily limit in Netlify Blobs (fails closed), Gemini Interactions API with `store: false`, one retry on a bad answer, short error codes, logs codes only
- [x] App: `coachClient.ts` (25 s timeout, cancel, offline), one request at a time, one review a day + one Refresh, thin-data rule, "Review after each workout" (off by default)
- [x] Settings → Coach (explanation before Turn on, passcode with Show, Test connection as a ping, What gets sent with Copy, Delete Coach history, localhost note), Home card, `/coach` with history; pain safety message first
- [x] Backup: passcode and today's cache excluded, history round-trips, restore keeps the phone's passcode
- [x] `netlify.toml`, `.env.example`, `.gitignore` (`.env*`, `.netlify/`), `npm run check:secrets` (also in `/verify`)
- [x] Walkthrough with a stubbed function, dark and light: Coach off sends nothing, turn on, What gets sent, wrong and right passcode, review, cache, Refresh, offline, pain first, turn off
- [ ] Deploy to the existing site with the CLI and get a real review on the phone (the user does this with the real key)

### C0 — Calisthenics: survey, foundations and data
- [x] Code map of every concept in the brief, with the mismatches and how each is handled (`docs/calisthenics/CODE-MAP.md`)
- [x] Gym regression test, with expected values captured on the pre-calisthenics code (commit 17a6fc9); passes with calisthenics workouts in the same database
- [x] Baseline walkthrough screenshots of the gym side, both themes (`tests/baseline/gym/`, not in git)
- [x] Types: `SessionDay` gains `'cali'`; calisthenics fields on Exercise, Session, Entry, SetRow, Settings; every place that reads a day handles `'cali'` (rotation days through `isDay`)
- [x] Seed: `src/data/seed/calisthenics.json`, `caliSeed.ts` lookups, `ensureCaliSeed` (126 exercises, 30 overlays; keeps hidden and rep ranges; second run does nothing; a gym seed update keeps the overlays)
- [x] `npm run check:cali-seed` (`caliSeedCheck.ts`), passes on the seed and fails clearly on broken copies
- [x] 7 new equipment entries with borrowed drawings until C8; kept out of the gym machine picker
- [x] Dexie version 3 (`plans`), migration test from a filled version 2 database
- [x] `repo.cali` (`caliRepo.ts`): kit, plans (one active), step / prerequisite / ladder overrides, `startCaliSession`, `buildCaliHistory`; settings gain `homeMode` and the `cali` block
- [x] Backup: `plans` and the `cali.*` keys round-trip; files without plans import; still `backupVersion: 1`
- [x] CSV: 8 new columns (mode, focus, ladder, added_kg, band, form_broke, gtg, format)
- [x] Volume weights (LOGIC 7.1) through `setWeightForVolume` and `EntryStat.volumeSets`; gym stats unchanged
- [x] All `CALI_*` constants; `dayScope` (colour from focus, SPEC 19)
- [x] Fixture builders (Appendix C) and `saveFixture`
- [x] Walkthrough in both themes: same 247 checks and 81 screenshots as before; screenshots match a pre-C0 run made the same day apart from the clock and existing tie-order flips

### C1a — Calisthenics: mode switch, Home, equipment, picker
- [x] Training mode on start (`applyStartupMode`): an owner with data gets Gym and the "New: calisthenics" card once; a fresh install keeps no mode and shows "Set up calisthenics" (until C4's onboarding)
- [x] Settings → Training mode (Gym / Both / Calisthenics), links to My equipment and Calisthenics settings
- [x] Gym Home: unchanged in Gym mode apart from the card or the "Try calisthenics · Hide" link; Gym · Calisthenics switch in Both
- [x] Calisthenics Home: resume card, "Train freely with the discs below.", six focus discs with Last and Same as last time, suggestions, This week (per focus, plus gym count), last session, weigh-in
- [x] `full` (green) and `skill` (violet) colours in both themes, contrast-checked; `DayDisc` takes a focus
- [x] My equipment (`/settings/kit`): 14 items with drawings, bands (add, rename, reorder, delete with a confirm), weights you can add
- [x] Calisthenics settings (`/settings/calisthenics`): advanced skills, hold timer count and count-in, sounds, vibration, pair rest, glossary link, the LOGIC 12.1 safety note word for word (tested against the doc)
- [x] Glossary (`/help/glossary`): A to Z with search
- [x] Calisthenics picker (`/cali/start/:focus`, and adding to a calisthenics workout): This focus / Everything, Only what I have, Your usual, families easiest first, last-time lines for reps and holds, greyed rows with "Needs …", search across the whole library with a Gym group; the gym picker is unchanged
- [x] Info sheet: family and difficulty in words, coaching, common mistakes, needs with missing items marked, tempo, wrist note (only when calisthenics is on)
- [x] Custom exercise from calisthenics: Kind (Calisthenics / Both / Gym only), family, reps or hold, one side, Can add weight, needs checklist; day from the family, pictures from the needs
- [x] Walkthrough: 25 new checks and 14 screenshots (390 and 360 px, fresh profile), 272 checks and 95 screenshots in each theme; gym screens match the baseline apart from the new card, link and Settings section

### C1b — Calisthenics: workout, logger, hold timer, summary, History
- [x] Logger for calisthenics exercises in a calisthenics workout (`CaliLoggerScreen`, chosen by `LogRoute`): reps or seconds, Hold timer, left and right, + Add weight (through `nextLoad`, with your weights as chips), band chips strongest first, Form broke down (turns off after each set), warm-up chip, RIR; last time as "3, 3, 3"; the gym logger is untouched
- [x] Hold timer (`domain/cali/holdTimer.ts` reducer, `HoldTimerSheet`): count-in, count up or down, beeps from Web Audio (`state/beeps.ts`, no files), vibration, wake lock; Stop puts the seconds in the draft, Log logs; leaving or hiding the app stops it and keeps the time
- [x] Too easy / Too hard (`domain/cali/stepSwitch.ts`, `StepSwitchSheet`): next or previous step on the seed ladder that you have the kit for and isn't already in the workout; replace with no sets, add after with sets (CA-9); says why when there is none
- [x] Calisthenics swap (`domain/cali/swap.ts` `suggestCaliSwaps`, a branch of `SwapSheet` titled "Swap"): same family, kit, ±1 then ±2 difficulty, painful joints left out, same ladder first, then difficulty, then most logged (CA-10)
- [x] Workout screen: focus disc and "Pull · Calisthenics", sets as "3 · 3 · 3" / "20 s", Too easy / Too hard / Swap on each card
- [x] Summary: Time, Exercises, Sets, Hold time; added-weight volume only when weight was added; band and "form broke" on the sets; no "Next time" until C2
- [x] Set edit sheet: added weight, band, Form broke down for calisthenics sets
- [x] History: focus disc and label, no "0 kg" on calisthenics rows, All · Gym · Calisthenics chips when you have both
- [x] `logSides` keeps band and form broke; round trip through backup and CSV tested
- [x] Walkthrough: 17 new checks and 8 screenshots (a full Pull workout: three taps for three sets, hold timer Stop and Log, swap, Too hard, summary, History, 360 px); 289 checks and 103 screenshots in each theme; gym screens unchanged since C1a

### C2a — Calisthenics: ladders engine, prescriptions and the workout
- [x] Ladders (`domain/cali/ladders.ts`): working step (newer Set my step beats an older log; else the hardest step logged in 28 days with 2+ sets; else ever), session score, graduation in 2 of the last 3 sessions (clean sets only; per-side steps need both sides; band sets count only on a band step with your lightest band), progress within a step, locked reasons, ready to move up, stalled
- [x] Your ladder edits (inserted and hidden steps) are applied everywhere through `effectiveLadder`
- [x] Prescriptions (`domain/cali/prescribe.ts`): one test per row R0–R7 and per LOGIC 14.1–14.5 worked example; range bias low, mid and high; after the top step; band moves both ways; added load through `computeTarget` (property test: every target is a weight you can make)
- [x] Snapshots on entries, refreshed while the workout is open and frozen after Finish; the 14.2 "Finish with" entry, linked through `transitionOf`, removed when it is no longer wanted and kept as a normal entry once it has sets
- [x] Records in `EntryStat.cali` (most reps by added weight and band, longest hold, heaviest added, new step); STATS_VERSION 3 rebuilds once; deleting a workout moves "new step" to the right one
- [x] Logger: step badge and ladder, target card with Why? and "Switch to … for today", the draft filled per set from the target, rest from the prescription. Split into `useCaliDraft`, `CaliLoggerHeader` and `CaliSetExtras` (263 lines)
- [x] Workout cards: "Step N of M", "Ready to move up", the target line ("Next step: diamond push-ups · 3 × 5–12 · aim 5, 5, 5" when the rule names another exercise), "Finish with: push-ups × 15" / "Finishes …"
- [x] Summary: a Ladders section ("40% → 60%", "step 2 → step 3", "step 3 done"), records ("New step: …", "Most reps: 15", "Longest hold: 30 s", "Heaviest: +10 kg × 5"), "Started a new step", "Next …" per exercise
- [x] Same as last time uses your current step and says "Using X instead of Y: you moved up."; Too easy says why the next step is locked ("Ab Wheel Rollout: needs an ab wheel")
- [x] Speed: all 19 ladders on 750 + 250 workouts in about 15–20 ms (test limit 50 ms)
- [x] Walkthrough: 20 new checks and 7 screenshots (graduation with New step, move up with Why? and Switch, a new step, the 14.2 transition workout, 360 px); 309 checks and 110 screenshots in each theme; gym screens unchanged against the baseline (only dates, scroll and tie order differ)

### C2b — Calisthenics: skill tree, ladder pages, Home strip, picker, info sheet, your steps
- [x] `domain/cali/ladderView.ts`: the level line (one point per workout, step + progress as it stood then, dots where a step was finished, labels on each new step), node states, "Step 4 of 9 · Your step", the Home strip choice, skill tree sections, standard wording, an exercise's places on ladders, the picker's ladder rows, prerequisite status, the current step's last sessions, and putting your exercise on a ladder or taking it off
- [x] Ladder page `/cali/ladder/:id`: step and progress, chart (`charts/LadderChart.tsx`, loaded on demand, 6 KB) with 12 weeks / 6 months / 1 year / All, every step with stage, range, standard and status (Done on date, Your step with its last 3 sessions, Next, Locked with the reason), alts as chips, prerequisites (read-only), the ladder note, Set my step with the confirm, and your steps with Remove
- [x] Skill tree `/cali/skills`: Push, Pull, Legs, Core, Skills; each ladder a lane of steps, easiest at the bottom, with done / your step (progress ring) / next / locked / not started; Tree and List views; the 5 advanced ladders behind "Advanced skills (5)" with what to manage first
- [x] Home: the Ladders strip (up to 4 ladders trained in the last 28 days, most recent first, step, progress bar, dot when ready to move up, "All ladders →")
- [x] Picker: a Ladders scope (one row per ladder, ticking adds your step, or the next one when you are ready), "Pull-up · Step 4 of 9 · Your step" on rows, and ladder order within each family
- [x] Info sheet: "On a ladder" with the step, Easier / Harder chips that show that step in the same sheet, and the standard to move up
- [x] Custom form: "Put it on a ladder" (a ladder of the same family, and after which step); it takes the range and standard of the step before it; `repo.cali.putOnLadder` / `takeOffLadder`; a deleted exercise drops out of its ladder
- [x] Walkthrough: 19 new checks and 9 screenshots (strip, ladder page and chart, info sheet, skill tree, list at 360 px, Set my step, picker rows and Ladders scope, Put it on a ladder and Remove); 328 checks and 119 screenshots in each theme; the gym info sheet, picker, swap, logger and session screenshots are pixel-identical to the baseline

### C3a — Calisthenics: level tests, placement, the test flow and results
- [x] `domain/cali/tests.ts`: `levelFor` (bounds and step levels; your own step takes the level of the nearest easier seed step), `placeOnLadder` (min, max, `@result`, `stepAtLeast`, catch-all; step 0 when tests were taken but nothing matches; null when none were), `placementOf` (the highest placement of any test, then the nearest easier step your kit allows), `strengthProfile` (pull rule; "from your training"), `trainingLevel`, `typicalSets`, `retestDue`, intro rows, the flow order, the warm-up, the step test set, result lines and starting steps
- [x] Placement wired into `workingStep` rule 4 through `ladderEnv` (`ctx.placement`); free-workout prescriptions follow it
- [x] Repo: `startTestSession`, `getTestRun` / `updateTestRun` / `endTestRun` (kv `cali.testRun`, never backed up), `saveTestResult` (one entry and one working set; saving again replaces it), `openTestResults`, `latestTestResults`, `testHistory`, `testReport`
- [x] `/cali/test` intro (tests for your kit, optional ones ticked or not, about 15–20 minutes), `/cali/test/run/:sessionId` (warm-up with the Skip question, +1 counter, hold timer counting up, step list with locked steps, 3-minute rest with Skip rest, Skip this test, End test, resumes after a reload), `/cali/test/:sessionId` results (radar with the last test as a dashed outline and the levels as text, result lines with changes, training level, starting steps with Move up)
- [x] A test workout opens its flow or its results from the resume card, History and `/session/:id`; it shows as "Test · Calisthenics" in History
- [x] A test set counts 1 for the heat map; a result of 0 counts nothing
- [x] Walkthrough: 21 new checks and 8 screenshots on a fresh profile (pull-up bar, floor, wall): intro → warm-up → dead hang on the timer (34 s) → pull-ups 0 → leave and resume → push-ups 9 on the counter → split squat from the list → hollow hold 20 s → results (CA-17 profile 2/2/2/2, beginner; negatives on the pull-up ladder; Move up on the push-up ladder) → History. 348 checks in each theme; gym screenshots identical to a same-day run of C2b apart from tie order, the How-to connection check and a scroll position behind a dialog

### C3b — Calisthenics: Progress → Tests tab, Home test and retest cards
- [x] Progress → Tests (`/progress/tests`): the latest radar with the test before as an outline, a line per test over time (latest result, level, the one before, sparkline), Test again, and every test workout; an empty state with Take the level test
- [x] The tab shows once a calisthenics workout is finished, in Calisthenics or Both; never in Gym mode
- [x] Home: "Take the level test" until a first test (under the discs before your first workout, after This week later); "Time to retest" when `retestDue`; neither while a test is open
- [x] Calisthenics settings → Retest reminder: every block / 6 weeks / off
- [x] Back and Done on a test opened from the Tests tab return to the tab
- [x] Walkthrough: 13 new checks and 7 screenshots; 361 checks in each theme; gym screenshots compared with a same-day run of C3a

### C4a — Calisthenics: plans, Next up, plan workouts and pairs
- [x] `domain/cali/plan.ts`: template choice, generate, rotation, Next up, week strip, 4-week blocks with a deload week, slot filling from your ladders, time estimate and trimming to the minutes you chose; `planSession.ts` (a whole session or plan, with what was left out and why), `pairs.ts`
- [x] Prescriptions in a plan: the slot's sets, the goal's range bias, deload (sets × 0.6), welcome back after 10 days (C12), exercises on no ladder by their own range (OWN)
- [x] Repo: `planView`, `previewPlan`, `createPlan` (archives the old plan), `updatePlanLevel`, `startNewBlock`, `startPlanSession`, `planSessionInfo`, `lockedGoals`; the retest card follows the plan's block
- [x] Make a plan `/cali/plan/new`: goal (with "Needs a base first"), days, minutes and preferred days, then the plan with Level test, equipment Change and Start using this plan; answers live in the address
- [x] Home: Next up (session, week, first exercises, Start, Other session, this week) or Make a plan; welcome back and Start block N+1 notes
- [x] Your plan `/cali/plan`: Next up, week strip, block bar, every session; Start a new block, Make a new plan, Archive
- [x] Plan workouts: plan name and week in the header, A1 / A2 cards joined with "Alternate: A1, rest 45 s, A2, rest 45 s", "Next: A2" in the logger with half rest, New step tag, Next up on the summary
- [x] Level test results: Update my plan
- [x] Plan matrix test (CA-19): every goal × 2–6 days × 3 kits × 3 levels; CA-20 (rotation), CA-21 (deload and block end)
- [x] Walkthrough: 37 new checks and 21 screenshots on a fresh profile; 398 checks in each theme. Two script races fixed (the install card, and leaving Settings before the training mode was saved). Long step names, deload, block end and welcome back were looked at once at 360 px in both themes with a strong profile and full kit, with the checks of `a11y.mjs`: nothing found. Gym screenshots compared with a same-day run of C3b: only clock times, tie order and frames caught mid-animation or before a list had loaded differ

### C4b — Calisthenics: welcome flow, safety note, plan editor, plans list, skill practice
- [x] Welcome flow `/welcome`: opens by itself on an empty phone, once. What you train, equipment, goal, days, level test or skip, then the plan; answers live in the address; Skip on every step; I already have a backup restores a file
- [x] Owner's way in: Take a look, Try calisthenics and Set up open it at What do you train? (Both chosen for an owner); Close changes nothing but the equipment you ticked
- [x] Safety note (`CALI_SAFETY_TEXT`): once, before the first level test, plan or calisthenics Home; also in Settings → About with a short text about your data
- [x] A level test started while making a plan leads back to it (See my plan), also after a reload
- [x] Plan wizard: Choose a plan myself (every template with its days and levels), skill practice on rest days
- [x] Plan editor `/cali/plan/:id/edit`: days, minutes, preferred days, order of sessions, rename, add (ladder, one step easier, fixed exercise), move, remove, sets (same or per level), rest, pair letter, optional; minutes estimate with a warning; Undo for the last change; Reset to template
- [x] Plans list `/cali/plans`: Make active, Delete (archived plans only; workouts stay)
- [x] Change goal from Calisthenics settings and the plan's ⋯ menu: keeps the plan when it fits, else offers a new one
- [x] Skill practice: a card on Home on days that aren't yours, and in Other session; it never moves the plan on
- [x] Tests: `tests/cali/c4b.domain.test.ts`, `c4b.data.test.ts` (CA-16, CA-22). Walkthrough: 446 checks and 187 screenshots in each theme, on an empty profile (welcome to plan, editor, plans list) and on one with gym data from before calisthenics (What's new → Both → test → plan → skill practice), all new screens also at 360 px. Gym screenshots compared with a same-day run of the C4a build: only clock times and the order of same-day ties differ. The checks of `a11y.mjs` (now also the welcome steps, plan editor and its sheets, at 390 and 360 px) find nothing; `offline.mjs` now waits for the page instead of looking once, which failed on the C4a build too

### C5 — Calisthenics: formats, timers, warm-ups, greasing the groove
- [x] Warm-up card on calisthenics workouts: tick each item, or a guided player with a countdown for holds and side changes; also before a level test
- [x] Cool-down card after the last exercise, with the same ticks
- [x] Easy first set: one optional lighter set before the first hard exercise; it never counts as a working set
- [x] Interval timer `/session/:id/timer` for circuit, EMOM, AMRAP and Tabata: get-ready countdown, beeps, pause, skip, Done or Fewer… after each set, rounds and extra reps for AMRAP
- [x] The timer never logs a set you didn't confirm; unanswered sets are listed at the end. Leaving, a reload or another app pauses it and keeps your place
- [x] Conditioning plans use the timer; a free calisthenics workout can choose a format in the picker
- [x] Greasing the groove: setup `/cali/gtg`, one-tap card on Home, a choice in the plan wizard and the welcome flow; a practice row in History
- [x] Calisthenics settings → Timers, with a note that sound follows the browser
- [x] Tests: `tests/cali/c5.domain.test.ts` (71), `c5.data.test.ts` (20). Walkthrough: 503 checks in each theme (`scripts/walkthrough-c5.mjs` holds the new stories), new screens also at 360 px. Gym screenshots compared with a same-day run of the C4b build: only clock times, the order of same-day ties and frames caught mid-animation differ. `a11y.mjs` (now also the timer, warm-up player and GTG), `check-contrast.mjs` and `offline.mjs` find nothing

### C6 — Calisthenics: progress, records, feed, weekly report and recap
- [x] All · Gym · Calisthenics chips on Exercises, Records and the Balance workouts chart, once a calisthenics workout exists and the mode is Calisthenics or Both
- [x] Ladders tab: one card per ladder with your step and its line
- [x] Exercise page for calisthenics: ladder chart first, best clean reps or hold, added weight, practice (GTG) as grey dots, deload weeks shaded, records, recent sessions
- [x] Records: newest step per ladder, most clean reps, longest hold, most added weight
- [x] Feed: new step, moved back a step, test change, new plan, changed plan, block finished; a Calisthenics filter
- [x] Weekly report: workouts by focus and Ladders this week; C7's rule findings will show under This week's findings
- [x] Monthly recap: steps gained, longest hold, best test change, calisthenics workouts; records now read "23 new records"
- [x] Body weight tab: lines for added weight
- [x] No new tables, stored fields, settings or libraries
- [x] Tests: `tests/cali/c6.domain.test.ts` (36), `c6.data.test.ts` (11; CA-26, CA-27). Walkthrough: 547 checks in each theme (`scripts/walkthrough-c6.mjs` holds the new stories), new screens also at 360 px. `perf-cali.mjs`: every Progress screen opens within 500 ms with 750 gym and 250 calisthenics workouts. Gym screens compared pixel by pixel with the C5 build in both themes: the same except the recap wording and, in gym mode with calisthenics history, the PR badges on old calisthenics workouts in History

### C7 — Calisthenics: suggestion rules and safety
- [x] Rules C1 and C3–C12 (move up, stalled, step down, pain, foundations, retest, block finished, skill practice, volume jump, missed sessions, welcome back), each with a test that fires and one that doesn't, and a snapshot of every sentence
- [x] Home: at most 3 cards, safety first, ✕ hides one for 14 days. In Both mode the two Homes share them; Gym mode shows no calisthenics card
- [x] Pain in a workout: the card names a kinder exercise with Switch for today; after sharp pain or tingling it offers nothing that loads the joint
- [x] Foundations: advanced skills stay locked until the base is there, the ladder page says what is missing and how, I understand, show it anyway opens them (with a line in the Feed). A step you already train never locks
- [x] Start block, Change plan and Switch for today buttons, and links to the ladder, the level test and the plan
- [x] The gym rules read gym workouts only; gym-only history gives the same cards as before
- [x] Faster start with a long history: each table is read once (about 3.5 s instead of 4.2 s with 1,000 workouts, in the background)
- [x] No new tables, settings or libraries
- [x] Tests: `tests/cali/c7.safety.test.ts`, `c7.rules.test.ts`, `c7.data.test.ts` (CA-28, CA-29, CA-30). Walkthrough: 573 checks in each theme (`scripts/walkthrough-c7.mjs` holds the new stories), new screens also at 360 px. Gym screens compared pixel by pixel with the C6 build in both themes: no difference

### C8 — Calisthenics: drawings, info sheets and glossary
- [x] Drawings for the 7 calisthenics items (wall, low bar, rings, parallettes, weight vest, slider, vertical pole); nothing borrows a drawing any more
- [x] 12 new movement patterns (support hold, muscle-up, planche, front lever, back lever, handstand, L-sit, human flag, conditioning, jumps, mobility, scapular) and 32 skill pose drawings built from one skeleton (`poseKit.ts`)
- [x] About 50 more drawings linked by exercise id, so no calisthenics exercise shows a misleading picture; no weights on bodyweight moves
- [x] `MovementPictogram` picks the exercise drawing, then the skill pose, then the pattern. Holds show one figure, no arrow
- [x] Gym exercises keep their drawings; an exercise shared by both sides shows the calisthenics drawing only in Calisthenics or Both mode. The 12 new movements are offered in the custom form only for calisthenics exercises
- [x] "?" help on RIR, EMOM, AMRAP, Tabata, negative, tuck, straddle, false grip, GTG and deload, from the glossary; Escape closes only the top sheet
- [x] Info sheet: calisthenics section first, 48 px easier/harder chips, "Words used here", hold caption
- [x] No new tables, settings or libraries
- [x] Tests: `tests/cali/c8.drawings.test.ts` (29, CA-31), `c8.glossary.test.ts` (17); the seed check fails when an apparatus, pattern or pose has no drawing. Walkthrough: 605 checks in each theme (`scripts/walkthrough-c8.mjs`). Contact sheet: `npx tsx scripts/contact-sheet.tsx light cali`. The slow m4b, m8 and gym regression tests get 20 s each

### C9 — Calisthenics: the Coach for calisthenics, and privacy for others
- [x] Payload version 2: workouts can be `cali`, and in Calisthenics or Both mode a calisthenics block (plan, up to 8 ladders with step, standard, next step, progress and last 3 scores, latest test with changes, GTG and working sets this week) and the C findings. Gym mode: the same payload as before apart from the version number
- [x] Custom calisthenics exercises are sent as "Custom exercise"; gym custom names as before
- [x] Reply version 2 with the "skill" area; the function answers each payload in its own version, so phones that have not updated keep working, and the app refuses a reply in another version
- [x] Version 2 instruction: talk in steps, move up only when ready, never skip foundations, deload week is lighter, never contradict a C finding
- [x] Without a passcode: Settings → Coach says "AI review — private to the app owner. If you were given a passcode, enter it here.", the card never shows, and nothing is sent (CA-32)
- [x] The Coach card on calisthenics Home too; "What gets sent" and the explanation mention the calisthenics data
- [x] No new tables, kv keys, settings, libraries or requests
- [x] Tests: `tests/cali/c9.coach.test.ts` (21: block, payload, schema, prompt and function), `c9.data.test.ts` (3, CA-33). Walkthrough: `scripts/walkthrough-c9.mjs` (fresh phone with every request recorded; owner phone restored from `scripts/c9-backups.ts`). `docs/COACH.md` and `docs/DEPLOY.md` say how to deploy the changed function

### C10 — Calisthenics: polish, performance, docs and release (1.1.0)
- [x] Screen pass (CA-35): `scripts/cali-shots.mjs` saves 50 screens (17 on a fresh phone, 33 with a history using the longest names in the seed, from `scripts/c10-backups.ts`) in light and dark at 390 and 360 px, and fails on cut-off text or sideways scrolling. Fixed: picker step and last-time lines wrap, long calisthenics exercise names, the plan name and the skill tree subtitle wrap in the header (`PageHeader` `wrap`)
- [x] Speed: `scripts/perf-cali.mjs` adds calisthenics Home, the picker, a ladder page, the skill tree and the plan (all under 500 ms with 750 gym and 250 calisthenics workouts; slowest is the Body weight tab, 436 ms); `scripts/perf-cali-domain.ts`: a prescription 0.1 ms, all 19 ladders 4.7 ms, a whole plan 5.6 ms (medians, target 50 ms)
- [x] Accessibility: hold timer announces only the count-in, running, "Target reached" and the stop (one live line), and hides the ring with reduced motion; skill tree Tree / List buttons 48 px; `a11y.mjs` covers the calisthenics screens and the hold timer and is clean at 390 and 360 px with no exceptions left. The strength radar already had its text list, the skill tree its List view
- [x] Offline (CA-34): `offline.mjs` restores a calisthenics phone, goes offline, opens 14 calisthenics screens and logs and finishes a workout
- [x] The four gym fixes approved in C10: page header line height (tails of g and y), Front / Back and Strength / Volume 48 px, rep range steppers stacked so the boxes are full width, joints on top in the gym pain map
- [x] Release: version 1.1.0; database still version 3; a phone on the C9 build kept every row when updated to this build and showed "New version ready" (checked in the browser); DEPLOY has the release steps
- [x] Docs: `docs/calisthenics/USER-GUIDE.md`, README (calisthenics, sharing with friends), DEPLOY (checks, release), CLAUDE-CODE-GUIDE, CODE-MAP
- [x] Tests: `tests/cali/c10.a11y.test.ts` (4)
- [x] Walkthrough: 631 checks in each theme, no console errors. Gym screenshots against C9 change only where C10 meant them to: page titles (taller line, tails of g and y show), Front / Back and Strength / Volume, the rep range editor, plus dates and clock times

#### Acceptance checks CA-1 to CA-35
| Check | Proven by | Result |
| --- | --- | --- |
| CA-1 upgrade, Home as before, What's new once | tests/cali/c0.data.test.ts (version 2 → 3 keeps every row), c1a.data.test.ts (What's new once), gym screenshots vs `tests/baseline/gym/` | pass |
| CA-2 calisthenics never in gym Last done, usual, suggested, same as last, Other | tests/cali/gymRegression.test.ts ("adding calisthenics sessions … leaves every gym-only output unchanged") | pass |
| CA-3 weekly sets and heat map shared; GTG 0, circuit 0.5 | gymRegression.test.ts, c0.domain.test.ts | pass |
| CA-4 export → delete → import round trip; Dexie upgrade | c0.data.test.ts (round trip, upgrade, old file) | pass |
| CA-5 126 exercises, 30 overlays, ids, hidden and overrides kept | c0.data.test.ts, `npm run check:cali-seed` | pass |
| CA-6 kit filter, greyed search with the reason | c1a.domain.test.ts, walkthrough (C1a) | pass |
| CA-7 three sets, three taps | walkthrough.mjs (CA-7) | pass |
| CA-8 hold timer count-in, Stop, Log | c1b.domain.test.ts, walkthrough.mjs (CA-8) | pass |
| CA-9 Too hard replaces or adds | c1b.domain.test.ts, c1b.data.test.ts | pass |
| CA-10 calisthenics swap | c1b.domain.test.ts | pass |
| CA-11 LOGIC 14.1–14.5 examples | c2.domain.test.ts | pass |
| CA-12 per-side graduation | c2.domain.test.ts | pass |
| CA-13 band sets never graduate the pull-up step | c2.domain.test.ts | pass |
| CA-14 ladder chart one point per session, new steps labelled | c2b.domain.test.ts ("labels the first workout on each new step"), walkthrough (C2b) | pass |
| CA-15 Set my step | c2.domain.test.ts, c2.data.test.ts | pass |
| CA-16 welcome flow to a plan with only available exercises | c4b.domain.test.ts, walkthrough.mjs (CA-16) | pass |
| CA-17 LOGIC 14.7 test example | c3.domain.test.ts, c3.data.test.ts, walkthrough | pass |
| CA-18 Move up, never down | c3.domain.test.ts, c3.data.test.ts, walkthrough | pass |
| CA-19 every goal × days × kit × level makes a valid plan | c4a.domain.test.ts | pass |
| CA-20 Next up follows the rotation | c4a.domain.test.ts, c4b tests, walkthrough | pass |
| CA-21 week 4 deload, C7/C8 after week 4 | c4a.domain.test.ts, c7.rules.test.ts | pass |
| CA-22 editing copies once, Reset to template | c4b.domain.test.ts, c4b.data.test.ts, walkthrough | pass |
| CA-23 EMOM phases | c5.domain.test.ts | pass |
| CA-24 AMRAP to sets | c5.domain.test.ts, c5.data.test.ts, walkthrough-c5.mjs | pass |
| CA-25 GTG one tap, per-day session | c5.domain.test.ts, c5.data.test.ts, walkthrough-c5.mjs | pass |
| CA-26 PR wall, badges and recap agree | c6.domain.test.ts, c6.data.test.ts | pass |
| CA-27 weekly report has calisthenics and ladders | c6 tests, walkthrough-c6.mjs | pass |
| CA-28 every C rule positive, negative and message snapshot | c7.rules.test.ts and its snapshot | pass |
| CA-29 wrist pain → C5 and swap excludes wrist work 14 days | c7.rules.test.ts, c7.safety.test.ts, walkthrough-c7.mjs | pass |
| CA-30 planche locked, override with feed event | c7.safety.test.ts, walkthrough-c7.mjs | pass |
| CA-31 every exercise drawn, 32 distinct poses | c8.drawings.test.ts, `check:cali-seed`, contact sheet in both themes | pass |
| CA-32 no passcode: private, no request to the function | walkthrough-c9.mjs (every request recorded) | pass |
| CA-33 owner payload with the calisthenics block validates, reply renders | c9.coach.test.ts, c9.data.test.ts, walkthrough-c9.mjs | pass |
| CA-34 offline, every calisthenics screen works | scripts/offline.mjs (14 screens and a whole workout) | pass |
| CA-35 walkthrough light and dark, no console errors; nothing cut off at 360 px | walkthrough.mjs (631 checks in each theme, no console errors), scripts/cali-shots.mjs (200 screenshots) | pass |

## Decisions log

| Date | Decision | Reason |
| --- | --- | --- |
| 2026-11-11 | Logger keeps the one-draft-row + **Log set** design instead of a list of pre-filled rows | Already one tap per repeated set; simpler on a phone |
| 2026-11-11 | Home's three plate discs are the day picker; "Other" added as a smaller option | Fewer screens between opening the app and logging |
| 2026-11-11 | Backup keeps the built format (`backupVersion`, `tables`) | Already in use; spec format was a draft |
| 2026-11-11 | IDs use `newId()` | `crypto.randomUUID` fails on a phone over plain http |
| 2026-11-11 | Equipment drawings are the main exercise picture; movement pictograms come later as a second picture | The user does not know machines by sight |
| 2026-11-11 | M1.5 split into M1.5a (choosing and starting) and M1.5b (logging and finishing) | Too large for one session (Claude Code review) |
| 2026-11-11 | Swap offers up to 3 alternatives, today only, spread across equipment | User request |
| 2026-11-11 | "Your usual", "Last done", "Suggested next" and Same as last time read only **finished** workouts with logged sets; an exercise ticked but never logged does not count | An open or empty workout should not shape the suggestions |
| 2026-11-11 | A search always looks at every day, whatever scope chip is on; hidden exercises appear in search with a "Hidden" tag | Spec 1.2; found by the walkthrough |
| 2026-11-11 | The "Add exercise" link shows under a no-result search and at the bottom of the list | Brief says no-result; spec 1.3 says both |
| 2026-11-11 | Same as last time copies exercises that had sets, in session order, including hidden ones; it refuses while a workout is open | Keeps the order exact and the one-open-workout rule |
| 2026-11-11 | Stale check uses the last set time, or the start time when there are no sets; runs on Home. With no sets the dialog offers Discard | Brief wording; no sets = nothing to finish |
| 2026-11-11 | Only your own exercises can be edited or deleted; built-in ones can only be hidden | Seed is re-applied on library updates |
| 2026-11-11 | Custom exercise form has a Compound/Isolation toggle (drives the default rep range); movement pattern is stored as `other` with no field until M9 | Spec 1.3 needs a category for rep-range defaults |
| 2026-11-11 | Equipment chips in the picker stay per-equipment (as built), not the spec's fixed list | Already built and working |
| 2026-11-11 | Muscle groups with more than 8 rows start collapsed, except the first and the one with the most-used exercise; filtering or searching opens them all | Brief section "Exercise picker" |
| 2026-11-11 | `rankUsual` removed; `usualFor(day)` now returns ids and uses `usualExercises` | Spec 1.2 rule replaces count-only ranking |
| 2026-11-12 | The picker's ticks are handed to the Add exercise form and back through `state/pickerDraft.ts` (saved just before opening the form, read on return, cleared right after). The search text is not kept | A one-way handoff cannot leave old ticks in a later visit. The new exercise is not ticked for you |
| 2026-11-12 | Counts on screen use `pluralize()` in `domain/format.ts` ("1 exercise", "2 exercises", "1 set"); the Home resume line is built by `resumeCardLine()`. Also fixed on Home recent workouts, History, the open workout header and the delete-workout dialog | One helper so the same mistake cannot return |
| 2026-11-12 | New sets are saved with `typeSource: 'auto'`; only choosing a type with the chip (or editing it) makes a set `'manual'`. Sets logged before M1.5b stay `'manual'` and are never reclassified | The warm-up rule only touches automatic sets, and old workouts must not change |
| 2026-11-12 | Auto warm-up runs on Finish (brief section 4, over spec 2.4's "when the entry completes"), and after Finish every add, edit or delete re-checks that exercise. An automatic warm-up goes back to working if its heaviest set is removed. Sets with no weight are skipped; exactly 60% stays working | Keeps open workouts from changing under you, and keeps finished ones consistent |
| 2026-11-12 | A left/right pair is one set in totals and numbering (only the left row counts in set counts; all volume counts). M2 keeps this inside `countsAsSet` | Avoids double counting before M2 |
| 2026-11-12 | Long-press on a weight or reps number opens the keypad sheet; tapping still types with the phone keyboard. Limits: 0–500 kg, 0–100 reps, 0–3600 s, 0–10,000 m. The keypad is on the logger only, not in the set edit sheet | Brief says long-press; the limits for time and distance are our own choice |
| 2026-11-12 | Long-press on a logged set opens the edit sheet with the note box focused; a tap opens the same sheet. The sheet now also has the type chip and a note | One sheet for everything about a set |
| 2026-11-12 | Done · next exercise marks `doneAt` only if the exercise has sets, then opens the next card in order (or the list after the last). Logging another set clears it | A done mark with no sets means nothing |
| 2026-11-12 | The body weight question shows once on the summary right after Finish (again on a reload before you answer). It starts from the latest saved weight, or 70.0 kg with a note when none exists. One weight per day: saving again replaces it and keeps other measurements | `latestBodyweight()` is the one place M2 swaps for the 7-day average |
| 2026-11-12 | Settings gets a small Workout section with Reps in reserve (off) and Keep screen awake (on). M7 regroups Settings | The brief needs both toggles now |
| 2026-11-12 | History PR badge uses `newBestSessionIds` (one pass, same rule as `findNewBests`); M2 replaces it with `prFlags`. History rows also show exercises count and duration in minutes | Brief section History |
| 2026-11-12 | Fixed in the shared `Sheet`: its focus effect re-ran on every render, pulling focus back to the panel while you typed in a field inside a sheet. It now runs only when the sheet opens | Found while testing the set note box; it would also have closed the phone keyboard on each keystroke in the set edit sheet |
| 2026-11-12 | The walkthrough's "Done with this exercise" step became "Done · next exercise" (the button was renamed on purpose) and now answers the body weight prompt; its hold helper scrolls the field to the middle first | Behaviour changed deliberately |
| 2026-11-12 | "Your usual" order checked against build-spec 1.2 and the M1.5a brief (logic.md has no usual rule): the code was right, the original data test expected the old count-based order and was wrong. A new test with hand-worked medians now separates median order from count, name and newest-session order | Order is by median position in the sessions where the exercise appears |
| 2026-11-12 | `domain/e1rm.ts` is deleted; `epley`, `bestE1rm` and `topSet` live in `domain/calc.ts` and every import was updated. `setVolumeKg`, `findNewBests`, `newBestSessionIds` and `priorBestE1rm` are gone (stored PR flags replace them) | One home for the maths, no duplicate re-export file |
| 2026-11-12 | Volume now follows the load-type rules: per-hand lifts count both dumbbells, one-side exercises logged without a side count both sides, bodyweight and assisted lifts use your body weight (0 when none is known). The Summary, History and Home volume numbers for dumbbell lifts are therefore about double what they showed before | Brief and logic.md 5/6; approved before building |
| 2026-11-12 | A single rep with nothing in reserve is its own e1RM (it used to add 3%); the one-rep case in docs/logic.md 6 | Matches the spec |
| 2026-11-12 | The Summary and History "Sets" count counted sets only (working and failure; drop sets and warm-ups left out, a left/right pair is one). `DROP_COUNTS_AS_SET` is false | Brief section M2 |
| 2026-11-12 | `EntryStat` has one extra field, `bestRepsByLoad`, so "most reps at exactly this load" can be worked out from stats. It is not indexed, so there is no Dexie version change. More reps only count as a record at a load you have used in an earlier workout | The spec's EntryStat has no per-load reps |
| 2026-11-12 | Stats exist only for finished workouts with sets, are never exported, and are rebuilt (a) once when the app opens and `statsVersion` in the database is missing or old (so your existing workouts get stats), (b) after a backup import, (c) from Settings → Rebuild statistics. Bump `STATS_VERSION` when the maths changes | Existing workouts had no stats; derived data must never be restored from a file |
| 2026-11-12 | Saving a body weight recomputes bodyweight and assisted lifts from that date; editing your own exercise recomputes its stats. Every set add, edit or delete in a finished workout recomputes that exercise from that date | Their numbers depend on body weight and on the exercise definition |
| 2026-11-12 | `latestBodyweight` now returns the 7-day average (`bodyweightOn`) to the nearest 0.1 kg, so the body weight prompt can start from an average rather than a single weigh-in | Brief: M2 changes this one function |
| 2026-11-12 | Progress list headline stays your all-time best e1RM (labelled "best est. 1RM"), with the heaviest set and a trend line ("Improving · +1.9% a week", "Flat", "Dropping", or "Trend after 3 workouts"). The Summary badge names the record: "New best · est. 1RM X kg", or "heaviest set", "most reps", "most volume" | Approved before building |
| 2026-11-12 | Walkthrough checks that read a list right after saving now wait for it (`until`), and the helper is defined at the top | They raced the database; several failed intermittently |

| 2026-11-12 | Body map shapes started from react-body-highlighter 2.0.5 (MIT; licence in `public/licenses/`), split and extended by hand, mirrored so left and right match. The library was installed with `--no-save`, copied and uninstalled; it is not a dependency | Spec 3.1 option A |
| 2026-11-12 | Felt is asked per exercise, on **Done · next exercise**, only when the exercise has sets. Skip saves nothing. A **Felt** button on the logger and a Felt button per exercise on the summary (also used when editing history) reopen it | logic.md 3 and spec 2.5 say per exercise |
| 2026-11-12 | Felt `source` is `edited` once you tap anything (even if you tap back to the default), `default` only from Looks right. Left and right are one felt mark | Spec 3.4; only edited marks count as evidence in logic.md 8 |
| 2026-11-12 | Pain `side` is `l`, `r` or `both`; neck and lower spine always save `null`. Severity 3 or tingling shows `painSafetyMessage` straight after saving | Spec 3.5; M5's S1 reuses the function |
| 2026-11-12 | Swaps avoid joints with a joint pain mark of severity 2 or more in the last 14 days (`PAIN_AVOID_*` in constants). Muscle pain marks do not affect swaps. The swap sheet subtitle names the joints | MASTER-PROMPT M3 |
| 2026-11-12 | Removing an exercise from a workout keeps its pain marks and sets `entryId` to null. Deleting a whole workout deletes its felt and pain marks | Pain is health information; the spec is silent on this |
| 2026-11-12 | Double-tap zoom works on the empty background only; on a muscle a quick second tap is a second felt tap. Zoom also by pinch, drag to pan, and a + / reset button | Spec 3.4 asks for both, and acceptance needs two quick taps to count twice |
| 2026-11-12 | In heat map mode `BodyMap` only draws; the label-then-open behaviour is `heatTap()` in `domain/bodymap.ts` for M4's Muscles tab to call | Real heat data arrives in M4 |

| 2026-11-12 | M4 split into M4a (charts, Exercises tab, exercise detail, Feed) and M4b (Muscles, Balance, Body weight, Home weigh-in, sample data) | Too large for one session; same call as M1.5 |
| 2026-11-12 | The Progress tab bar shows only the built tabs (Exercises, Feed); M4b adds the rest to the `TABS` list in `ProgressScreen.tsx` | No tab that leads to a fake screen |
| 2026-11-12 | The feed has no "Rep range changed" event: the app does not store when a range changed. Adding it needs a stored event log (Dexie version 2) | Decided to skip until something else needs that log |
| 2026-11-12 | Feed rules: "Back to …" for any gap of 21+ days; "Dropped" once per gap, on day 21, needing 3+ workouts in the 56 days up to the last one (stopping again after coming back is a second event); deload week = 7 days from its first deload workout; recurring pain = marks in 3 different workouts within 14 days; body weight event when the 7-day average moves 1 kg or more from 4 weeks before, once per move | Spec 4.6 and logic.md 8 |
| 2026-11-12 | Chart numbers: e1RM uses 0.1 kg rounding; sessions above 10 reps do not count for e1RM (existing rule), so a 12-rep set can set a rep record but not an e1RM | Existing logic.md 6 rule |
| 2026-11-12 | Recharts is in its own lazy chunk (about 107 KB gzipped) loaded with the exercise detail page, so opening the app is not slower. Sparklines are plain SVG, not Recharts | Keeps the long list light |
| 2026-11-12 | The exercise detail's personal map averages your last 5 *edited* felt maps over all those entries (strong 2, light 1, none 0, rounded). Fewer than 5 is fine, and it says how many | Spec 4.2 item 6, logic.md 3 |
| 2026-11-12 | Exercise names open the detail page from the Progress list, the Summary (name and PR badge), the feed and the muscle page. History rows stay whole-row links to the workout, because a link inside a link is not valid | Spec 4.2 |

| 2026-11-12 | Heat levels: Volume uses each region's `targetMin`/`targetMax` (below min = 1, min to max = 2, above max = 3; a region with 0 sets is always grey). Felt = edited felt marks over the entries that trained the muscle (main or helping) in the last 28 days; defaults are not evidence. Pain = muscle marks in the last 28 days (joint marks stay on the joint). The week selector only changes Volume; Felt and Pain are always the last 4 weeks. The 4-week average is the 28 days ending today, divided by 4 | Spec 3.6 and logic.md 8, 9 |
| 2026-11-12 | Push and pull sets (Balance tab) count each set once per group: 1 if any region of the group is a main muscle of the exercise, else 0.5 if only a helping one. A chest exercise with two chest regions is one push set, not two | Summing region by region would double count |
| 2026-11-12 | Body weight tab: "change vs last week" compares the 7-day average now with the one 7 days earlier and shows nothing unless both windows have a weigh-in. Relative strength is a list of the 4 most-logged compound lifts (e1RM ÷ 7-day average) with a sparkline each, not a multi-line chart; there is no picker yet | Four coloured lines are hard to tell apart; the brief only asks for defaults |
| 2026-11-12 | Measurements (waist, chest, arm, thigh) are saved on today's `BodyLog` row, 10 to 300 cm, blank fields ignored. No Dexie change: `BodyLog` already had the fields | Spec 4.5 |
| 2026-11-12 | Sample data lives in `src/dev/` and is reached only by a dynamic import behind `import.meta.env.DEV`. Loading it replaces workouts, felt, pain, body logs and stats; exercises, notes and settings stay. The confirmation offers "Save a backup first". `scripts/check-no-sample.mjs` (`npm run check:build`) searches `dist/` for the marker | Brief: never in a production build |
| 2026-11-12 | Chart code is preloaded when Progress opens (`chartModules.ts`) and charts render without a Suspense fallback once loaded. Before this, Balance and Body weight took about 900 ms because React holds a fallback for 300 ms | The 500 ms target |
| 2026-11-12 | Speed with 12 weeks of sample data, production build, headless Chrome: Exercises 45 ms, Muscles 114 ms, Balance 152 ms, Body weight 124 ms, Feed 135 ms from another tab (under 210 ms when opened by its link). 750-session data functions in Node: Muscles, Balance and Body weight each well under 500 ms (see `tests/progress.speed.test.ts`) | Spec 4.7 |

| 2026-11-12 | M5 split into M5a (loads, targets, My gym) and M5b (rule engine, safety rules, Home cards, dismiss) | Too large for one session; same call as M1.5 and M4 |
| 2026-11-12 | A target is worked out from history each time it is shown, not stored. M5b stores only findings (needed for dismiss and snooze) | A stored target can go stale when you edit a past workout |
| 2026-11-12 | Steps: barbell, EZ and trap bar use the exercise's step rounded up to a pair of your smallest plates; plate-loaded, Smith, landmine, plate and added bodyweight load use the same; machines and cables use the step saved on the exercise's machine note, else My gym's default (the seed's own step is ignored for stacks, your own custom exercise's step is kept); dumbbells and kettlebells follow your rack. Added weight on bodyweight lifts moves by a pair of plates (2.5 kg by default), as logic 7 says | Brief says the gym profile is the only place that knows what loads exist |
| 2026-11-12 | Below the bar weight the step grid starts at 0 (so an EZ bar at 10 kg or a light bar still works); coming up from below the bar lands on the bar | Only one bar weight in My gym |
| 2026-11-12 | At the end of the dumbbell list the + button stays put, and a target that would need a heavier dumbbell than you own keeps the weight and says so | Never suggest a weight you cannot load |
| 2026-11-12 | "Use a smaller step after a failed jump" (logic 7 row 3) is worked out from your last 6 workouts, not stored: an increase followed by a first set below the range within them makes the next step a pair of smallest plates | No extra stored state |
| 2026-11-12 | Timed holds add 10 s to the best hold last time; distance exercises get no target. Bands get reps only | Logic 7 |
| 2026-11-12 | P1 with the last set at RIR 0 shows as a P2 card (same weight, aim for the top) until the top is reached twice in a row | Logic 7 row 1 |
| 2026-11-12 | "Last time" and the targets treat two workouts on one day by when they started (before, the order was arbitrary) | Found in the walkthrough; the target and the Last time card disagreed |
| 2026-11-12 | The target card shows for workouts in progress and for a finished workout's summary ("Next time"), and is quiet (a short sentence) while an exercise has fewer than 2 sessions | Spec 2.2 item 3 |

| 2026-11-12 | No Dexie version 2: the `suggestions` table and its indexes already existed in version 1, and the new fields (`dismissedUntil`, `target`, `why`...) are not indexed, so there is no migration to write. `version(1)` is untouched | Spec: adding unindexed fields needs no migration |
| 2026-11-12 | Suggestions are derived data: left out of backups, cleared by a wipe, rebuilt by `repo.refreshAll()` after a restore or after loading sample data | Same rule as entry statistics |
| 2026-11-12 | Rules run in a queue, one refresh at a time, and a failing run is logged and ignored so it can never break logging. `openedApp()` runs in the background after the app is ready, not before | Safety and speed |
| 2026-11-12 | Home shows only S1, S2, G1 and G2. Next targets (P1–P5) live on the target card, S3 and F1 on the exercise (logger, detail page, summary), records (I1) on the summary | Spec 5.5 "Where it shows" |
| 2026-11-12 | S1 hides until tomorrow when dismissed, the others for 14 days. A changed fingerprint (a third pain mark, a longer stall, a new target) shows the card again and clears the dismissal | Spec 5.2 |
| 2026-11-12 | S3 (pain on one exercise in 2 workouts in a row, same place) cuts the next target's weight by 15% (`PAIN_LOAD_CUT`), rounded down to a weight you can load, and offers swaps that spare the joint. The cut is held in the stored S3 finding and applied by `applyPainCut` in the logger and summary | Logic 8 |
| 2026-11-12 | G1: stalled = the last 4 sessions flat or dropping with no e1RM or heaviest-set record in them. Step 1 (add a set) only if the muscle's 4-week average is under its target, else step 2 (switch rep range); step 3 (swap) after 3 more sessions each | Logic 7 |
| 2026-11-12 | G2: a lift "dropped" when its latest e1RM is more than 3% below the one before and it was done in the last 7 days (`DELOAD_DROP_PCT`). Accepting sets `deloadUntil` 6 days ahead; workouts started up to then are marked `isDeload`. The session screen has a "This is a deload week" toggle | Spec silent on "dropped" |
| 2026-11-12 | F1 covers the "target missed" case only; the "unexpected muscle" information note from logic 8 is not built | Low value; can be added with the same felt maps |

| 2026-11-13 | Weekly rules (W1–W4) look at whole Monday-to-Sunday weeks, never the week in progress, so nothing reads "low" on a Tuesday. They stay quiet when you have not trained for 10 to 14 days, so a break does not look like a failure. W1, W2 and W4 skip regions whose target minimum is under 4 (shins, hip flexors) and regions you have never trained as a main muscle. W1 and W4 report at most the 3 regions furthest below target | Spec silent; avoids a wall of cards |
| 2026-11-13 | W1 suggests the exercise you did most for that region in the last 8 weeks (else the first compound for it) and adds 2 to 4 sets (the gap to the minimum, between 2 and 4) | Brief: "from your own most-used exercises" |
| 2026-11-13 | W3 checks hold when both of the last 2 full weeks are off. Day balance uses the last 4 full weeks and fires when the most-done of Push, Pull, Legs is done at least twice as often as the least (and at least twice). It also fires when one day was never done | Logic 9 |
| 2026-11-13 | B1 needs 3 weigh-ins in each of the two 7-day windows (now and 14 days ago). The rate is the change in the 7-day average divided by 2 weeks, in % of the earlier average. Exactly on the edge of the goal range counts as on track | Logic 11 |
| 2026-11-13 | Choosing a different goal (or the first goal) sets `goalSetOn` to today; changing height, year or sex does not. The goal band starts at your 7-day average on that day and widens by the goal's lowest and highest weekly rate; with no weigh-in around that day there is no band | Logic 11, spec 4.5 |
| 2026-11-13 | The weekly findings in a report, and its stalled list, are the stored rows and describe now, so they show for this week and last week only | Past findings are not stored |
| 2026-11-13 | "Fastest improving" = exercises done that week whose e1RM trend up to the end of that week is Improving, ranked by % a week, top 3 | Spec silent |
| 2026-11-13 | The day picker hint reads the stored W1 findings: "Mid & lower chest low last week" under the day of the exercise W1 suggested. The spec says "this week", but a partial week is always low on Monday | See the first decision |
| 2026-11-13 | Home order under the discs: suggestion cards, This week, Last session, body weight, backup reminder, then the existing Recent workouts list. The suggestion cards moved from above the discs to below them, as the brief says. The backup reminder links to Settings; the one-tap save is M7 | Brief |
| 2026-11-13 | Saving the profile is serialised: leaving one box then the next used to be able to lose the first value. The profile boxes fill from the saved profile once, so a save cannot overwrite what you are still typing | Found in the walkthrough |

| 2026-11-13 | Rest timer length is a setting (60 to 300 s, default 120, steps of 15). The logger counts up as before and, at the chosen time, turns bold, says "Rest over" and buzzes once where the phone can. It never blocks anything | Brief; the timer was already count-up |
| 2026-11-13 | Muscle targets: min 0 or more, max at least min and at most 60. An override equal to the library's is dropped, and a refused value goes back to what is saved. Changing a target re-runs the weekly rules at once | Spec silent |
| 2026-11-13 | Count volume by what I feel: an exercise needs 3 edited felt entries; its split comes from the average of the last 5 edited maps (strong counts 1 set, light 0.5). Exercises without that keep the library split. Only edited maps count | Logic 8 |
| 2026-11-13 | Save a backup uses the share sheet only on a phone (Android or iOS user agent, and file sharing supported); a computer always downloads. Closing the share sheet saves nothing and does not reset the reminder | Keeps the walkthrough and desktop use predictable |
| 2026-11-13 | sets.csv: header `date,day,exercise,set,type,side,weight_kg,reps,seconds,metres,rir,note` (side is an addition so left and right rows can be told apart), CRLF line ends, a byte order mark, set numbers from 1, text that starts with = + - or @ gets a leading apostrophe so a spreadsheet does not run it | Brief, plus spreadsheet safety |
| 2026-11-13 | Updates: `registerType` is now `prompt`. A waiting version shows "New version ready" on Home and in Settings → About, with a Reload button, and "Finish your workout first" while a workout is open. It never reloads by itself | Brief |
| 2026-11-13 | The install card shows once: the browser's own prompt where there is one (Chrome, Edge, Android), else the Share → Add to Home Screen hint on iPhone and iPad. Never when already installed. Dismissing or installing hides it for good (`settings.installDismissedAt`) | Brief |
| 2026-11-13 | `suggestions` stay out of backups; a restore re-runs every rule, so findings and records are worked out again. A dismissed card comes back after a restore | Derived data |
| 2026-11-13 | The target boxes save when focus leaves the row (not between the two boxes) and never overwrite a box you are still typing in | Found in the walkthrough: saving the minimum used to reset the maximum you had just typed |

| 2026-11-13 | `fflate` (MIT, about 6 KB gzipped) is the one new library, approved for the photo zip. It loads only when you save or restore photos. Photos go into the zip uncompressed (they are JPEGs already) next to an `index.json` | Brief: ask before adding |
| 2026-11-13 | Dexie version 2 only adds `progressPhotos`. `version(1)` is untouched; a test upgrades a populated version 1 database and checks every row of every table | Brief |
| 2026-11-13 | Restoring the JSON backup keeps your photos (it clears every table except `progressPhotos`); only the photo zip and Delete everything change them. The JSON backup never contains photos or their dates | Photos are not in the JSON backup, so a restore must not throw them away |
| 2026-11-13 | One photo per pose per date: saving another front photo for the same day replaces it. A set can be 1 to 3 photos. The date cannot be in the future | Spec |
| 2026-11-13 | No live camera preview or pose outline (a file input cannot show one): the sheet shows the tip "Same spot, same light, relaxed, phone at chest height" instead. The Front camera is the default, with a switch for the Back camera | Brief allows the tip |
| 2026-11-13 | The photo reminder is not shown before the first set of photos | Not nagging someone who never started |
| 2026-11-13 | PR wall: "New" means a workout in the last 14 days was flagged with a record, exactly the workouts the summary badge flags. "Most reps" is at the heaviest weight you have used. Cards sort by the newest flagged workout (else the first workout). A test on the sample data checks the wall against the stored flags | Spec 7.6 |
| 2026-11-13 | Recap: "new records" counts workouts that set a record. Biggest gain = best e1RM in the month against the best before it (a lift first done this month is not eligible). Most-trained muscle counts helping muscles half (or your felt map if that setting is on). Longest gap is between workouts inside the month. A month with fewer than 4 workouts, or with no workouts in the month before, shows no comparison wording | Spec 7.6 |
| 2026-11-13 | The photo input in Settings and the JSON restore input are told apart in the walkthrough by their `accept` attribute | Two file inputs on one screen |

| 2026-11-13 | Pictograms are data, not 44 hand-drawn files: a figure is a hip position, a torso angle and two limbs (by angle or by where the hand or foot goes, with two-bone reach for the elbow or knee). Each pattern is a start pose, an end pose, what is held, scenery and the joint the arrow follows. A change to the figure fixes all 44 at once | Consistent, testable, and quick to adjust from the contact sheet |
| 2026-11-13 | Working muscles tint the body part that stands for them: chest, back and abs tint the torso; shoulders, biceps and triceps the upper arm; forearms the forearm; quads, hamstrings, glutes and hip muscles the thigh; calves and shins the shin. Helping muscles are never tinted | Brief: primary muscles only |
| 2026-11-13 | A custom exercise starts with the generic figure (`other`) until you choose a movement; existing custom exercises keep `other` until edited. Saving now writes `iconKey` as `equipment.pattern` (it was `other`), so one existing test expectation changed | Spec 6.1 |
| 2026-11-13 | The logger's equipment card now holds two tiles side by side with the machine name underneath, so it is taller than before | Two tiles do not leave room for text beside them on a phone |
| 2026-11-13 | Tests check that every figure stays on the canvas in both positions, that the start and end positions differ (except a dead hang), and that all 44 render differently | Catches bad numbers without looking at each figure |

| 2026-11-13 | `EntryStat.totalSets` added and `STATS_VERSION` is 2 (stats rebuild once on open). History and Home read stored stats instead of every set; only an open workout is totalled from its sets. A test checks `rowStats` equals `sessionStats` | 750 workouts made History take 800 ms |
| 2026-11-13 | `useProgressInputs` is one shared live query for everything on screen | Home had four copies reading the whole history |
| 2026-11-13 | History shows 100 workouts at a time and the Feed 26 weeks, each with a "Show earlier" button | A five-year history rendered 750 rows |
| 2026-11-13 | Speed targets: in-app screen 300 ms (charts and reports 500), a cold address 1500 ms. Measured at 748 workouts: about 1 s cold, under 420 ms in-app | MASTER-PROMPT M10 |
| 2026-11-13 | Green text uses a darker light-mode green; text on the green badge uses `--on-ok`; amber text uses `--amber`. The yellow Legs mark is a swatch beside a label and is exempt from 3:1 against the pale page | WCAG contrast |
| 2026-11-13 | Links inside a sentence are exempt from the 44 px tap-target scan (WCAG 2.5.8); stand-alone links and chips are 44 px or more | Reasonable for text links |
| 2026-11-13 | `robots.txt` disallows everything; the app is personal | Lighthouse SEO |

| 2026-11-18 | **Model `gemini-3.8-flash`**, checked on 2026-11-18 at ai.google.dev/gemini-api/docs/models (now served from aistudio.google.com/docs/models) and the model page: Stable, GA on 2026-09-02, structured output, thinking on by default (we send `thinking_level: "low"`), free tier available. Paid prices rise on 2027-01-01 (not used: free tier only) | Brief: current stable Flash-class model, checked, not from memory |
| 2026-11-18 | **Interactions API** (`POST /v1beta/interactions`) with `store: false`, not `generateContent` | Google calls generateContent legacy and recommends Interactions for new projects; `store: false` is documented there as the way to turn off storage of the request |
| 2026-11-18 | **No `temperature`** in the request (the brief asked for a low one) | Google: Gemini 3.6 and later ignore temperature and will return errors for it in a future release. Low thinking plus a strict schema keeps answers steady |
| 2026-11-18 | Reply length limits are checked by our validator, not trusted to Gemini's schema | Google: the model ignores unsupported schema keywords, and maxLength is not supported |
| 2026-11-18 | Free tier only, by the user's choice. The explanation sheet says Google may use free-tier content to improve its products. A quota error says when Google's limit resets (midnight Pacific = 1:30 pm India, 12:30 pm in US summer time) | User decision in the plan |
| 2026-11-18 | Deploy with the Netlify CLI (`netlify link --name`, `netlify deploy`, `netlify deploy --prod`), not Drop. `--build` is not a CLI flag; the CLI builds by default (`--no-build` skips it) | Drop does not deploy functions; the same site keeps the same address and data |
| 2026-11-18 | Daily limit: 10 requests a day in total, counted in Netlify Blobs (store `coach-limits`, key per India date), strong reads and conditional writes (ETag), up to 4 tries, then refuse. Any Blobs error refuses with 503 `limit_unavailable` before Gemini is called. A slot is taken before the call, so failed calls count. Netlify's own `config.rateLimit` (5 a minute per address) is a first layer | Brief: durable, cheapest, fail closed. `@netlify/blobs` approved |
| 2026-11-18 | "Test connection" sends `{ "ping": true }`: the function checks its settings, the passcode and that the counter store answers, without Gemini and without using a slot | Saves the free quota; approved in the plan |
| 2026-11-18 | Time budget: 20 s per Gemini attempt, 22 s in total; the retry (bad answer only) runs only with 4 s or more left. The app waits 25 s | Without a total budget, 20 s + a retry could outlast the app's 25 s |
| 2026-11-18 | Same-origin: the function sends no CORS headers and refuses a request whose `Origin` is another site (403 `forbidden_origin`); a request with no Origin (curl) still needs the passcode | Brief: same-origin only |
| 2026-11-18 | One repo function more than the brief listed: `coachPayloadInputs()`, the read the payload is built from (only the newest workout's sets and felt marks, sets mapped to numbers so notes are never read). "Review after each workout" is `settings.coachAfterWorkout`, saved through the existing `saveSettings` | The payload needs a read, and the second toggle is a setting like the others |
| 2026-11-18 | Backup: `coach.enabled`, `settings.coachAfterWorkout` and `coach.history` are in it; `coach.passcode` and `coach.latest` are not. A restore keeps the passcode already on the phone, and a passcode inside a file is ignored | Approved in the plan |
| 2026-11-18 | The pain safety message shows above Coach content (Home card and `/coach`) for **any** pain mark in the last 14 days, not only the S1 cases (sharp or tingling) | Brief 4.4; approved in the plan |
| 2026-11-18 | Felt marks in the payload are only maps you edited; "Looks right" defaults are left out | Defaults only repeat the library, and only edited maps are evidence (logic 8) |
| 2026-11-18 | Main lifts: compound exercises first, then by workouts in the last 56 days, newest, name; at most 6 (the brief said 6, with a hard cap of 8) | Brief lists both numbers |
| 2026-11-18 | A request started from Home or `/coach` is cancelled when you leave that screen; the automatic after-workout request runs in the background and is not tied to a screen | It has no screen to leave; it never blocks logging |
| 2026-11-18 | The Coach reply's text is shown as plain text (React escapes it); a test proves HTML in a reply is not rendered | Prompt-injection safety |
| 2026-12-16 | Calisthenics sessions are `day: 'cali'` with `caliFocus`; gym screens pick rotation days with `isDay(day)` (push, pull, legs), so a calisthenics workout never becomes a gym "last session" or suggested day | Brief 3.2: no separate mode field, gym side unchanged |
| 2026-12-16 | Weighted volume is stored as an optional `EntryStat.volumeSets`, set only when it differs from `workingSets`; shared weekly sets read `volumeSets ?? workingSets`. Derived, never exported, rebuilt on import | Gym stats stay byte-for-byte the same; `workingSets` stays the honest count |
| 2026-12-16 | `repo.cali` lives in `src/data/caliRepo.ts`; `createRepo` passes it its `startSession` | repo.ts is already 1,200 lines and is not split |
| 2026-12-16 | Calisthenics-only exercises are kept out of the gym picker (search too), swap, W1 suggestions and the muscle page list; shared exercises (overlays) stay | No visible change in C0; C1 decides the picker |
| 2026-12-16 | The 7 new apparatus items borrow drawings (wall, parallettes, slider → floor; low bar → squat rack; rings, pole → pull-up bar; vest → plates) through `APPARATUS_DRAWING_FALLBACK` until C8, and are left out of the gym machine picker (`GYM_APPARATUS_IDS`) | Catalogue test needs a drawing for every id; the gym form must not change |
| 2026-12-16 | `stepAtLeast` in a ladder's placement rule names a step on the **test's** ladder (LOGIC 10.1), so the seed check checks it there | The first version of the check flagged 4 correct rules |
| 2026-12-16 | Baseline screenshots are kept in `tests/baseline/gym/`, git-ignored (21 MB) | Approved in the C0 plan |
| 2026-12-16 | `NewSet` (repo.logSet) passes `gtg`, `band` and `formBroke` through | The fixtures log calisthenics sets through the real repo path |
| 2026-12-16 | C1 split into C1a (mode, Home, equipment, picker, info sheet, custom form) and C1b (session, logger, hold timer, Too easy / Too hard, swap, summary, History) | Approved in the C1 plan |
| 2026-12-16 | The gym picker keeps hiding calisthenics-only exercises, search included. The calisthenics picker's search covers the whole library, hidden and advanced ones too, with gym-only exercises in a "Gym exercises" group | Gym side unchanged; calisthenics users can still reach anything |
| 2026-12-16 | "Only what I have" is on at first and filters the lists only; a search always shows everything, greyed with "Needs …" | You can always find an exercise by name |
| 2026-12-16 | The calisthenics part of the info sheet shows only when the training mode is Calisthenics or Both | Shared exercises (push-ups, pull-ups) keep their gym info sheet in Gym mode |
| 2026-12-16 | No `/cali` route: Home shows the gym or calisthenics Home from `homeMode` | One Home URL; the switch decides |
| 2026-12-16 | A custom calisthenics exercise gets difficulty 5 (Moderate), low wrist load, each ticked need as its own required item, its day from its family and its pictures from its needs. Editing keeps coaching and other fields the form does not show | Spec 6.5 lists no difficulty field; 5 keeps it visible with advanced hidden |
| 2026-12-16 | "Take a look" and "Set up" open Settings → Training mode until C4 builds the short onboarding | SPEC 3.4 points at onboarding steps that come in C4 |
| 2026-12-16 | The calisthenics logger is its own screen (`CaliLoggerScreen`) picked by `LogRoute`, rather than branches inside `LoggerScreen` | The gym logger stays byte-for-byte as it was |
| 2026-12-16 | Until C2, the hold timer's target is the draft's seconds (last time's hold, or the starting value) | Prescriptions come in C2 |
| 2026-12-16 | Too easy / Too hard skip steps already in today's workout and walk on to the next available one; an alternative of a step counts as that step | Otherwise "Too hard" could add an exercise you already have open |
| 2026-12-16 | Added weight on calisthenics exercises steps with `nextLoad` (2.5 kg, the bodyweight grid), and your weights from My equipment are one-tap chips | Brief rule 7: no second load ladder |
| 2026-12-17 | C2 split into C2a (ladder engine, prescriptions, records, logger, workout and summary) and C2b (skill tree, ladder detail and chart, Home strip, picker Ladders scope, info sheet ladder section, "Put it on a ladder") | Approved in the C2 plan |
| 2026-12-17 | Band rule: a band set counts toward graduation only on a band-assisted step and only with your lightest band; band sets never move you onto the unassisted exercise | Approved in the C2 plan (CA-13) |
| 2026-12-17 | Calisthenics records live in `EntryStat.cali`; the gym `prFlags` are untouched. STATS_VERSION 2 → 3, so stats rebuild once on first open (about a second on the phone) | Rule 8: shared analytics stay shared; the gym records must not change |
| 2026-12-17 | Prerequisites don't lock steps until C7; with no history, the ladder has no working step until C3's placement | C7 and C3 own those |
| 2026-12-17 | Row R5 (step down) and "below range" use all working sets, including ones where form broke | With clean sets only, a session of all form-broke sets scored 0 and R5 fired before R6 (form) could |
| 2026-12-17 | The "Finish with" entry is created when the workout starts or opens and removed when no longer wanted, unless it has sets | Spec 18.3; never delete a logged set |
| 2026-12-17 | The snapshot stores `exerciseId` (optional), so a move-up or step-down target names its exercise on the card and in a finished workout | Without it the card showed the harder step's numbers under the easier step's name |
| 2026-12-17 | The "you moved up" note from Same as last time travels in navigation state, not storage | It is a one-time message |
| 2026-12-17 | Free workouts (no plan) use 3 sets, the middle of the range and no deload until C4 | LOGIC 5.7; plans come in C4 |
| 2026-12-17 | The ladder chart's y-axis starts at your first logged step and labels each step's band with its name; a finished step sits at the top of its band | Brief decision C2; integer ticks put "Push-Up" on the line of the next step |
| 2026-12-17 | The level line replays what you logged only: Set my step and placement are not drawn | A chart of logged work; the header shows the override |
| 2026-12-17 | Your exercise on a ladder takes the range and standard of the step before it (if both count reps or both seconds), else your rep range with 3 sets at its top; one ladder place per exercise | Spec 6.5 gives no fields for them |
| 2026-12-17 | Locked nodes on the skill tree show the exercise name; the reason is in the lock's label, the info sheet (needs marked ✕) and the ladder page | Showing only the reason hid which exercise it was |
| 2026-12-17 | The info sheet's Easier / Harder chips show that exercise in the same sheet (a small, inert change to the shared `ExerciseInfoSheet`) | Spec 6.4 asks for tappable chips; the gym sheet is unchanged |
| 2026-12-17 | The ladder chart on the Progress exercise page (spec 12.3) waits for C6, which owns Progress | Keeps C2 to the ladder screens |
| 2026-12-17 | C3 split into C3a (logic, repo, test flow, results) and C3b (Progress → Tests tab, Home test and retest cards) | Approved in the C3 plan |
| 2026-12-17 | Placement is the highest step any of your tests placed you on, so a weaker retest never lowers a ladder you haven't logged (CA-18). Set my step still lowers it | Approved in the C3 plan (decision 1) |
| 2026-12-17 | Until goals arrive (C4), the wall handstand and L-sit tests are listed as optional and unticked; dips (optional, no condition) start ticked; rows drop out when today's pull-ups (or your last result, if you skip them) reach 5 | Approved in the C3 plan (decisions 2, 3) |
| 2026-12-17 | A result of 0 is saved (it places you and sets your profile) but counts nothing for the heat map | Approved in the C3 plan (decision 4) |
| 2026-12-17 | A highest-step test saves the step you tap with its test standard: 5 reps (one-side steps), 20 (two-leg) or a 10 s hold; "the last protocol line says what counts" applies to the other tests only | Seed protocol; decision 5 |
| 2026-12-17 | Retest due: 'block' = week 4 of a plan block (C4) or 28 days, '6w' = 42 days (`CALI_RETEST_6W_DAYS`), 'off' = never; never before a first test | Approved in the C3 plan (decision 7) |
| 2026-12-17 | The results screen offers Move up only on your latest test; the training level line gives the median strength-slot sets of the templates (3, 3, 4) | Plans come in C4 (decision 9) |
| 2026-12-17 | Picked and skipped tests live in kv `cali.testRun` (not backed up), so a reload carries on from the next test; the rest countdown starts over | Keeps the flow on the phone without a schema change |
| 2026-12-19 | The Tests tab is hidden in Gym mode even with calisthenics history (tests stay in History) | Brief 3.2 rule 1: the gym Progress looks as before |
| 2026-12-19 | The first-test card stays on Home until you take a test, also for people with workouts; it has no Not now | Brief C3: "for people with no test" |
| 2026-12-19 | The Retest reminder setting (SPEC 17.3) is built in C3b | The retest card needs a way to turn it off |
| 2026-12-19 | A highest-step test's sparkline draws the step's place on its ladder; a step no longer on the ladder is left out | Its reps are always the test standard, so they show nothing |
| 2026-12-19 | C4 split into C4a (plans and plan workouts) and C4b (onboarding, safety note, What's new path, plan editor, plans list, skill add-on, choose a plan yourself) | Approved in the C4 plan |
| 2026-12-19 | Two optional, unindexed fields: `Plan.level` and `Entry.slot` (`sets`, `restS`, `hold?`); no Dexie version change. `hold` marks a slot that keeps its step (support work one step below yours), so it never moves up or down | Approved in the C4 plan; the open workout needs its slot's sets and rest |
| 2026-12-19 | After week 4, normal training goes on and Home offers Start block N+1; block 1 starts this Monday when made Monday to Wednesday, else next Monday (workouts before it count as week 1) | Approved in the C4 plan (2, 5) |
| 2026-12-19 | A goal's skill waits until you meet its prerequisites, with the reason on the plan, and joins by itself. A skill you already train or unlocked yourself isn't locked | Approved in the C4 plan (3) |
| 2026-12-19 | An exercise appears once per session; support slots keep their own step; `home_no_bar` gets a skill slot for goals with one; in `ppl6` handstand, planche and L-sit go on Push, levers and muscle-up on Pull | Approved in the C4 plan (4) |
| 2026-12-19 | A ladder you haven't started begins on its first foundation or beginner step you have the kit for; the goal's skill is never cut for time; a deload keeps the same exercises | LOGIC leaves these open |
| 2026-12-19 | The welcome-back rule applies to plan workouts only; a deload week you started yourself also counts for the plan | Free workouts keep the C2 rules |
| 2026-12-19 | From intermediate level, over 10 spare minutes adds one set to each strength slot, so a plan can show 4 sets where the test results say "about 3" | LOGIC 10 |
| 2026-12-19 | A circuit, EMOM or AMRAP over your minutes loses rounds, down to 2, after the LOGIC 10.4 cuts | LOGIC doesn't cover formats; a 20-minute plan said "About 49 min" |
| 2026-12-19 | "Needs low bar or gymnastic rings, plus bench, step or sturdy box": "plus" between groups when a group has choices | "and" read as one long list |
| 2026-12-20 | The safety note shows before the level test as well as before the plan, whichever comes first | Approved in the C4b plan; the test is the hardest effort in the flow |
| 2026-12-20 | Skill practice is stored under its own key `addon:SK`, isn't counted in "2 of 3 sessions done" and never moves the rotation | Approved in the C4b plan; the five-day plan already uses `SK` |
| 2026-12-20 | A session you edited keeps exactly your sets and rest: no goal extras, no cuts to fit your minutes, a warning when it runs long. Sessions you didn't edit work as before. The first edit starts from what the plan shows you | Approved in the C4b plan; the app must not undo your changes |
| 2026-12-20 | Changing days in the editor changes your week, not the sessions | Approved in the C4b plan |
| 2026-12-20 | Make active starts a new block if you trained with that plan before; only archived plans can be deleted | Approved in the C4b plan |
| 2026-12-20 | Skill practice shows on days that aren't your training days, until you finish a plan session or the practice that day; it stays hidden until you can train the skill, and the plan says why | Approved in the C4b plan |
| 2026-12-20 | Skipping the welcome flow leaves the training mode open: gym Home with the Set up calisthenics card. The flow never opens by itself again | Approved in the C4b plan |
| 2026-12-20 | A new kv key `cali.onboarding` (which test leads back to which page) isn't in backups; `cali.safetyAcknowledgedAt` and `cali.welcomeSeen` are | It only matters while you are making a plan |
| 2026-12-20 | `Session.formatPlan` (optional, not indexed) keeps the rounds, minutes and rest a workout started with; no Dexie version change and older backups still import | Approved in the C5 plan |
| 2026-12-20 | Greasing the groove shows in History but stays out of targets, records and workout counts. A GTG day is saved as finished from its first tap; a day with no sets left is removed | Approved in the C5 plan (1, 2) |
| 2026-12-20 | EMOM, AMRAP and Tabata sets show your step but never move it up or down; circuit sets count in full | Approved in the C5 plan (3) |
| 2026-12-20 | Timed targets: EMOM about half your best set, with work up to 40 s of the minute; AMRAP 5 for pulling (3 when half your best is under 5), 10 for pushing and core, 15 for legs, never above your best; Tabata 20 s, reps optional | Approved in the C5 plan (4, 6); the split by area fills a gap in LOGIC |
| 2026-12-20 | "Best set" for timed targets looks at the last 4 weeks, level tests included; timed, GTG, warm-up and banded sets don't count | Easy or assisted sets would pull the targets down |
| 2026-12-20 | The timer logs only what you confirm, and going to another app pauses it | Approved in the C5 plan (5); a phone may stop a page's timer in the background |
| 2026-12-20 | A deload week cuts rounds and minutes to 60%; EMOM and AMRAP minutes also shrink to fit your session length | LOGIC gives the set cut but not one for formats |
| 2026-12-20 | A free circuit rests 15 s between exercises, as the plans do | It was 0 s |
| 2026-12-20 | kv `cali.gtg` is in backups; `cali.timerRun` is not | The place in a timer only matters during that workout |
| 2026-12-20 | Records follow the workout they were set in: gym records for gym workouts, clean reps, holds, added weight and steps for calisthenics ones. This also fixed the badges in History and on Home | Approved in the C6 plan (1) |
| 2026-12-20 | An exercise's trend follows added weight once you use it regularly, and clean reps or hold until then | Approved in the C6 plan (2) |
| 2026-12-20 | The Balance chart groups by plate colour under All, and by focus under Calisthenics | Approved in the C6 plan (3) |
| 2026-12-20 | The feed says "Moved back a step" when a ladder line drops, and shows new plans, changed plans and finished blocks | Approved in the C6 plan (4, 5) |
| 2026-12-20 | Gym mode looks the same as before, even with calisthenics history | Approved in the C6 plan (7) |
| 2026-12-20 | One gym change: the recap says "23 new records" instead of "23 workouts with a new record" | Approved in the C6 plan (8); the number counts exercises that set a record, never workouts |
| 2026-12-20 | Added weight counts only bodyweight exercises; a backpack row is a loaded lift, not added weight | Found while testing |
| 2026-12-20 | The Progress screens share one live query, kept for 5 seconds after you leave | Each screen read everything again and passed 500 ms with a long history |
| 2026-12-21 | Pain with no exercise that spares the joint: a lower-wrist-load version for moderate wrist pain, otherwise leave it out for now | Approved in the C7 plan; the seed has few joint-sparing alternatives in the same family |
| 2026-12-21 | One pain card per sore spot on Home; the others show on their exercises | Approved in the C7 plan |
| 2026-12-21 | The retest is due after week 4 of the block has ended, or 28 days after the last test | Approved in the C7 plan; before, it showed at the start of week 4 |
| 2026-12-21 | The step down card clears once you log the easier step. That step stays your working step until you meet its standard again | Approved in the C7 plan; LOGIC 4.1 |
| 2026-12-21 | Show advanced skills shows the ladders; plans still build the base first | Approved in the C7 plan |
| 2026-12-21 | The volume warning needs four full weeks of history; the missed sessions card never shows on a 2-day plan | Approved in the C7 plan |
| 2026-12-21 | Plateau, record, felt, repeat pain and deload rules read gym workouts only | Approved in the C7 plan (A) |
| 2026-12-21 | Retest and block finished are suggestion cards on Home now; Start block also stays on the plan screen | Approved in the C7 plan |
| 2026-12-21 | In calisthenics workouts the joint dots on the pain map win a tap over the muscles around them (`jointsOnTop`) | Most dots opened the muscle instead, so wrist pain could hardly be marked. The gym map waits for an OK |
| 2026-12-22 | An exercise in both sides (`cali` set, gym exercise too) shows the calisthenics drawing only when the training mode is Calisthenics or Both (`usesCaliDrawings`); the gym logger is unchanged | Approved in the C8 plan (B) |
| 2026-12-22 | The RIR "?" sits with the other words in the calisthenics logger header, not in the RIR chip row | The extra button pushed the 4+ chip off the row at 360 px; RirChips is shared with the gym |
| 2026-12-22 | Escape closes only the topmost sheet (`Sheet.tsx`) | A help sheet opens on top of the format sheet; one press closed both. Only matters when sheets are stacked |
| 2026-12-22 | Custom calisthenics exercises go to the Coach as "Custom exercise"; gym custom names are sent as before | Approved in the C9 plan (1); the gym review stays as specific as it was |
| 2026-12-22 | The Coach card also shows on calisthenics Home, in Calisthenics and Both mode | Approved in the C9 plan (2) |
| 2026-12-22 | Version 2 sends calisthenics workouts with day `cali` instead of `other` | Approved in the C9 plan (3) |
| 2026-12-22 | The on/off switch stays for everyone; without a passcode it reads "private to the app owner" and the passcode box shows while the Coach is off. The card needs the Coach on and a passcode | Hiding the switch would break the M11 order (turn on, then type the passcode); the card rule keeps it off other people's Home |
| 2026-12-22 | The function answers in the payload's version (instruction, schema and check), and the app refuses a reply in another version | A phone that has not updated never gets a reply it cannot show; a half-updated server shows as "wrong shape" instead of a broken review |
| 2026-12-23 | Version 1.1.0 | Approved in the C10 plan (1): a big addition, nothing breaks, same database version |
| 2026-12-23 | The four waiting gym fixes are done: header line height, 48 px Front / Back and Strength / Volume, rep range steppers stacked, joints on top in the gym pain map | Approved in the C10 plan (2); the gym screenshots change only there |
| 2026-12-23 | The test and timer screens are not loaded on demand | Approved in the C10 plan (3): about 60 KB for some offline risk |
| 2026-12-23 | Long titles wrap only where you opt in (`PageHeader` `wrap`: calisthenics exercise page, plan, skill tree); gym headers keep one line | Calisthenics names are the longest in the app (up to 39 characters); a wrap everywhere would change gym screens nobody asked to change |
| 2026-12-23 | The picker's step and last-time lines wrap instead of cutting off (shared `PickerRow`) | "Step 3 of 6 · Your step" lost its ending at 360 px. Gym rows are one short line, so they look the same |
| 2026-12-23 | The hold timer's live line uses its own words ("Count-in started", "Timer running", "Target reached", "Stopped at 21 seconds") | Announcing every second is noise; repeating the visible "Get ready" would read it twice |
| 2026-12-23 | The comma lists of exercise names on History and the Last session card still stop at the edge | They are summaries; the workout lists every name. `cali-shots.mjs` skips them |
| 2026-12-23 | The ladder chart keeps short step names on its axis | It has 84 px for them; its label for screen readers and the step list below give the full names |

## Known issues
- Calisthenics (C7): with about 1,000 workouts, the suggestion cards are up to date about 3.5 s after opening the app in headless Chrome (4.2 s before C7, with fewer rules). The rules read each table once; the rest of the wait is Home reading the same tables. The screens themselves show at once.
- Calisthenics (C5): beeps, vibration and keeping the screen on during the timer and the warm-up player can't be tested here. Check them on the phone, also with the ringer on silent.
- Calisthenics (C5): in the plan editor, the sets and rest of a circuit, EMOM or AMRAP come from its rounds, so they can't be changed per exercise.
- Calisthenics (C3): free workouts still use the beginner set count; plans use your training level.
- Calisthenics (LOGIC 4.3, seen in C10): a session with fewer sets than the step's standard scores 0, because missing sets count as 0. Three 12-second front lever holds on a 4-set standard read "below 5 s for two sessions (0 s and 0 s)" in the step-down card. It follows the spec; the wording could say "only 3 of 4 sets" if you want it changed.
- Calisthenics (C2b): putting an exercise you already logged on a ladder updates its "new step" record at the next stats rebuild (finishing or editing a workout, or Settings → Rebuild statistics).
- Workout screen (since M1.5): tapping Finish in the instant before the sets load counts 0 sets and offers to discard the workout. The walkthrough waits for the sets; a fix touches the shared screen, so it waits for a milestone that may change it.
- Calisthenics (C0): a pairs (superset) workout counts its sets fully for muscle volume, like straight sets. LOGIC 7.1 only halves circuit, EMOM, AMRAP and Tabata.
- The Coach function changed in C9: until it is deployed again (`netlify deploy --prod`), reviews on the updated app say "The server did not accept the data".
- The main bundle grew from 843 KB to 1,001 KB (263 KB gzipped) with the calisthenics seed, which is read at start like the gym seed, to 1,041 KB (274 KB gzipped) with C1a's screens, to 1,067 KB with C1b's, to 1,102 KB (293 KB gzipped) with C2a's, to 1,130 KB (300 KB gzipped) with C2b's (the ladder chart loads on its own) to 1,158 KB (307 KB gzipped) with C3a's, to 1,203 KB (320 KB gzipped) with C4a's to 1,247 KB (331 KB gzipped) with C4b's to 1,299 KB (345 KB gzipped) with C5's to 1,324 KB (352 KB gzipped) with C6's to 1,348 KB (362 KB gzipped) with C7's, to 1,376 KB (370 KB gzipped) with C8's drawings to 1,381 KB with C9's, and stayed at 1,381 KB (370 KB gzipped) in C10; the test screens could load on demand if it matters (decided against in C10).
- Items that tie on the same date are ordered by random ids, so they can swap places between runs: the Progress exercise list, feed lines, and the joints named in the swap sheet ("neck and right knee" or "right knee and neck"). This existed before calisthenics. The walkthrough screenshots show it.
- The Coach has only been tested against mocks: the fake Gemini answers in the Interactions response shape read from Google's docs (`steps[].content[].text`). The first real review on the phone is the real test. If Google's answer shape differs, the function answers `bad_reply` and nothing breaks; the fix is in `outputText` in `netlify/lib/gemini.ts`.
- Whether Google sends a safety block as an HTTP error or inside `errors[]` is not stated in its docs; both are handled as `blocked`.
- `check:secrets` finds keys shaped `AIza…` and the real values only when they are in a local `.env` or the environment. Google's newer key types may not start with `AIza`.
- Netlify's per-minute rate limit can take up to 10 seconds to start counting, by Netlify's docs.
- One light-mode walkthrough run failed once in this session and passed on the next three tries. It is likely the timing problem already listed below; the failing step was not captured.
- With a review from Home, the card shows the cached review all day, even after a new workout. Refresh (once a day) on the Coach screen asks again.

- Phone-only checks are still to do (install, camera, share sheet, pinch zoom on the body map, the update prompt). Lighthouse 12 has no PWA category, so installability was checked through the manifest, the service worker and `scripts/offline.mjs`.

- Body map art is rough: the front figure has a gap at the knees (the shins float), a blocky head and a gap at the neck. Redraw or refine `shapes.ts` in M10; the IDs and coverage test stay the same.
- The map was checked with a mouse in Chrome only. Check pinch zoom, long-press (felt mode opens the pain sheet) and tapping small regions (side delts, rotator cuff, forearms, shins) with your thumb on the phone.
- The muscle page now shows this week's sets against the target and the change on last week. Per-exercise trend arrows on that page are still missing (M6).
- Several workouts on one day draw as a vertical line on the progress chart (one x position per date); the real use is one workout a day.
- The Pain heat map uses the same blue ramp as Volume (the colour key under the map says which mode it is) and does not outline recurring spots yet. The Balance W3 findings slot and the Body weight goal band are empty until M5 and M6.
- Pictograms: a few are the least clear and worth a second look on the phone: **rear fly** (a bent-over figure, the arm swings back), **fly** (the end position has both hands together in front of the chest), **carry** (the dumbbell is a small dot at the hand), **back extension** and **rotation** (shown as a cable chop; the seed also files Bicycle Crunch and Russian Twist under it). They show the right kind of movement but are the ones to redraw if you want clearer ones.
- Side views hide the far arm and leg, so a standing curl or press shows only one arm.
- Photo capture was checked in headless Chrome with a generated image through the gallery input. The real camera (`capture`) and the phone's photo orientation cannot be tested here: on the phone, take a front and a side photo in portrait, and check they are upright, small (a few hundred KB) and that compare shows them side by side.
- The Home recap card (1st to 7th of the month) is covered by unit tests of the date rule only; it was not shown in the browser because the walkthrough cannot change the date.
- A date picker's display (dd-mm-yyyy here) follows the phone's language.
- Photos are loaded into memory with their list (a few hundred KB each). With hundreds of photos the Photos tab will get slower; thumbnails would fix that.
- The update prompt and the install card cannot be fully tested in headless Chrome: their rules are unit-tested, and the install card is checked with a simulated browser event. Check on the phone: install the app, deploy a new build, open the app twice, and look for "New version ready" on Home.
- The share sheet for backups (phones only) is not covered by any test. Check on the phone that Save a backup opens the share sheet and that closing it saves nothing.
- The error screen is unit-tested but there is no way to make a real screen crash on purpose in the app.
- The weekly rules run once a Monday when the app opens (and after a restore or loading sample data). A new workout does not re-run them, so a W1 card can lag until the next Monday. The weekly report itself is always live.
- With the sample data, the report shows 7 weekly findings. They only appear in the report, the Balance tab and the Body weight tab, never on Home, but it is a lot for one screen.
- The goal band cannot be checked in the browser walkthrough (the goal starts today, and a band needs at least a day); it was checked once by hand with the goal moved back a month.
- The S1 banner sits above everything, including the top of an open sheet (the sheet's ✕ is hidden until you tap Got it; Done still works).
- A deload week only marks workouts and shades the charts; it does not halve the sets or lower the targets for you.
- The "unexpected muscle" felt note (logic 8) is not built.
- Warm-up sets are not suggested. The target card only covers working sets.
- The first run of the browser walkthrough right after another one has twice timed out waiting for the picker; running it again passed. Cause not found.

- Equipment drawings are schematic line art, not photos.
- 8 exercises have fewer than 3 swap alternatives (Tibialis Raise has none).
- The Exercise Database sheet in Claude has no apparatus column; the code seed is the source of truth for apparatus.
- Drag to reorder was checked with a mouse in Chrome only. Check it with your thumb on the phone; "Move up / Move down" in the card's ⋯ menu is the fallback.
- Keep screen awake is checked in the walkthrough with a stub that counts requests. Check on the phone that the screen stays on.
- The set edit sheet has no keypad (only the logger does).
- Only the search text is not kept when you come back from the Add exercise form; the ticks are.
- The custom exercise form uses a Main/Also/None checklist for muscles until M3 replaces it with the body map.
- Same as last time on Other and Your usual for Other are covered by unit tests but not by the browser walkthrough.
- The trend uses the dates of your workouts, so several workouts on one day read as flat. It needs 3 workouts, so a new exercise shows "Trend after 3 workouts".
- Reps records only count at a load you have used before, so a first time at a new weight is a weight record at most, never a reps record.
- The Progress tabs were timed with 12 weeks of sample data in headless Chrome on the dev machine, not on a phone. 750 sessions were timed in Node only (feed about 50 ms, exercise list and detail data under 10 ms). Charts render in the browser, which was not timed on a phone.
