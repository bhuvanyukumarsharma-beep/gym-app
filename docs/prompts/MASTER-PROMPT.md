# Gym App — master build prompt for Claude Code

> **How to use this file.** You do not paste this whole file into Claude Code. You keep it in the project at `docs/prompts/MASTER-PROMPT.md`, and each session you tell Claude Code which milestone to build (see `docs/prompts/START-HERE.md`, or type `/milestone M2`). Claude Code reads this file, `CLAUDE.md`, `docs/PROGRESS.md` and the two spec documents, then builds **one milestone** and stops for your review.
>
> Everything below is written **to Claude Code**.

---

## 0. Who you are working for, and what this app is

You are the engineer finishing **Gym App**, a personal gym progress tracker for one person, Bhuvanyu. He trains a Push / Pull / Legs split, uses kilograms, lifts mostly without a fixed plan, and uses the app **on his phone, in the gym, between sets**. He is not an expert in gym equipment, which is why every exercise shows a drawing of its machine.

What the finished app must do, in his words from the planning conversation:

1. **Log quickly.** Pick "Push" and see the usual push exercises; tick what he is doing today; log each set in one or two taps.
2. **Show progress.** Graphs and numbers that say whether each lift is improving, stalled or dropping, and what changed.
3. **Tell him how to improve.** Clear, rule-based suggestions ("go to 62.5 kg next time", "hamstrings are under-trained this week") that always explain why. No AI, no guessing.
4. **A dummy body he can tap.** This is the feature he called "very, very, very important". After an exercise, he taps where he *felt* it, and separately where it *hurt*. The app compares that with where the exercise *should* work, and over time paints a heat map of his training.
5. **Help in the gym.** "Machine taken? Swap" gives three alternatives on other equipment. A picture of every machine. A "How to do it" link. Dark mode.
6. **Keep motivation.** A wall of personal records, a monthly recap, and progress photos that never leave the phone.

Items 5 and part of 1 are built. Your job is everything else, done to the same standard, without breaking what works.

---

## 1. Read these first, every session

Read them in this order before planning anything. Do not skim the parts the current milestone touches.

| File | What it gives you | Authority |
| --- | --- | --- |
| `CLAUDE.md` | House rules, styling lessons, status | Always applies |
| `docs/PROGRESS.md` | Which milestones are done, decisions already taken, known issues | Update it at the end of every session |
| `docs/prompts/MASTER-PROMPT.md` (this file) | How to work, and the detailed brief for every remaining milestone | Wins over the spec where it explicitly reconciles the spec with the built code |
| `docs/build-spec.md` | Screens, data model, UI behaviour, acceptance checks (Parts 1–7) | Wins on UI and data structure |
| `docs/logic.md` | Formulas, thresholds, progression and pain rules, weekly analysis (sections 1–12) | Wins on numbers and rules |
| `docs/exercises.seed.json` | The 188 exercises, 23 muscle regions, joints | Same data as `src/data/seed/exercises.json` |

When the spec and the existing code disagree, follow section 4 of this file ("Where the built app differs from the spec"). If something is still unclear, see section 3.6 ("When to ask").

---

## 2. What already exists (do not rebuild it)

### 2.1 Stack and commands

- React 19, TypeScript (strict), Vite, Tailwind CSS v4 (`@tailwindcss/vite`, `@theme inline`, `@utility`, `@layer base`), React Router 7, Dexie 4 + `dexie-react-hooks`, Zustand 5, `vite-plugin-pwa`, Vitest with `fake-indexeddb`, `playwright-core` for the browser walkthrough.
- Fonts are bundled for offline use: **Big Shoulders Display** (headings and all numbers, via the `num` utility) and **Hanken Grotesk** (body).
- Commands: `npm run dev`, `npm test`, `npm run typecheck`, `npm run build`, `npm run preview -- --port 4173`, `npm run e2e` (needs the preview server and Chrome; `CHROME_PATH` overrides the browser; `SCHEME=light` ends the run in light mode).
- Current health: 53 unit tests pass, typecheck clean, build clean, e2e walkthrough passes in light and dark.

### 2.2 Architecture (keep it)

```
screens/  →  data/hooks.ts, state/  →  data/repo.ts  →  Dexie (data/db.ts)
        \__________________ all may import ________________/
                         domain/ (pure, imports only types/)
```

- `src/domain/` — pure functions only. No React, no Dexie, no `Date.now()` or `new Date()` without an argument; the caller passes `today` / `now`. Existing files: `constants.ts`, `e1rm.ts` (`epley`, `bestE1rm`, `topSet`), `prefill.ts` (`draftFor`, `startWeightKg`, `startReps`), `swap.ts` (`suggestSwaps`), `session.ts` (`setVolumeKg`, `sessionStats`, `findNewBests`, `rankUsual`), `format.ts`, `time.ts` (`isoDateLocal`, `isoDateTimeLocal`, `newId`), `backup.ts` (`validateBackup`), `inputs.ts` (`loadLabels`, `weightStep`, `repsLabel`, `repsStep`).
- `src/data/db.ts` — `GymDB`, **version 1** with every table from spec Part 6.2 already created (`felt`, `pain`, `bodyLogs`, `entryStats`, `suggestions` exist but are typed loosely and unused). Adding fields that are not indexed needs no migration. A new table or index needs `this.version(2)`.
- `src/data/repo.ts` — `createRepo(db)` factory plus a default `repo`. **The only module that touches Dexie.** Tests inject a fresh DB. Functions today: `init`, `getActiveSession`, `startSession`, `addExercises`, `removeEntry`, `swapEntry`, `finishSession`, `deleteSession`, `logSet`, `updateSet`, `deleteSet`, `previousPerformance`, `priorBestE1rm`, `usualFor`, `liftSummaries`, `getNote`, `setFormNote`, `getSettings`, `saveSettings`, `exportBackup`, `importBackup`, `wipe`. `DEFAULT_SETTINGS` lives here.
- `src/data/hooks.ts` — `useExercises`, `useActiveSession`, `useSession`, `useSessionEntries`, `useSessionRows`, `usePreviousPerformance`, `useFormNote`, `useNow`.
- `src/data/seed.ts` — `SEED`, `MUSCLES`, `MUSCLE_BY_ID`, `muscleLabel`, `ensureSeed` (keeps `hidden` and `repRangeOverride` when the seed version changes).
- `src/data/apparatus.ts` — 53 machines/stations with name, alternative name, where to find it, how to set it up.
- `src/state/theme.ts` — Zustand theme store (`system | light | dark`), mirrored to `localStorage` key `gym.theme`, applied as `data-theme` on `<html>`.

### 2.3 Screens and routes (`src/App.tsx`)

| Route | Screen | What it does today |
| --- | --- | --- |
| `/` | `HomeScreen` | Date, "What are you training?", three plate discs (Push red, Pull blue, Legs yellow) with "last done", resume card for an open workout, recent workouts |
| `/start/:day` | `PickerScreen` (mode start) | Search, scope chips (Day / Core / Everything), equipment chips, "Your usual", groups by muscle group (compound first, then library order), info button, sticky "Start workout · N exercises" |
| `/session/:id` | `SessionScreen` | Exercise cards with thumbnail, "Machine taken? Swap", info, remove; "Add exercise"; Finish; discard confirm |
| `/session/:id/add` | `PickerScreen` (mode add) | Same picker, adds to the open workout |
| `/session/:id/log/:entryId` | `LoggerScreen` | Equipment card, swap, cue, How-to link, form notes, last-time card, today's sets, weight and reps steppers prefilled by `draftFor`, warm-up toggle, **Log set** button, rest timer |
| `/session/:id/summary` | `SummaryScreen` | Time, exercises, sets, volume tiles, new-best badges, per-exercise sets, edit a set (`SetEditSheet`), delete workout |
| `/history` | `HistoryScreen` | Workouts grouped by month |
| `/progress` | `ProgressScreen` | Plain list of lifts with estimated 1RM (placeholder for M4) |
| `/settings` | `SettingsScreen` | Theme, save/restore backup, "Protect my data" (`navigator.storage.persist`), about, delete everything (type DELETE) |

Shared components: `ui/Sheet`, `ui/ConfirmDialog`, `ui/NumberStepper`, `ui/Icons`, `DayDisc`, `ExerciseThumb`, `equipment/EquipmentGraphic`, `equipment/drawings.tsx`, `FormNotes`, `HowToLink`, `ExerciseInfoSheet`, `SwapSheet`, `SetEditSheet`, `PageHeader`, `BottomNav`.

### 2.4 Behaviour that is already decided (keep it)

- **One active workout at a time.** Starting another while one is open shows a blocking dialog.
- **Only logged sets are stored.** A workout with no sets is discarded on Finish.
- **Swap:** no sets yet → replaced in place, `Entry.swappedFromId` keeps the *first* original; sets already logged → they stay, the new exercise is inserted right after (order + 0.5, then renumbered). The library never changes.
- **Prefill (`draftFor`):** the last set logged today for this entry, else the same set number from last time, else start weights by equipment.
- **IDs:** `newId()` (not `crypto.randomUUID`, which fails over plain http on a phone).
- **Dates:** local time with offset (`isoDateTimeLocal`), user is in Asia/Calcutta. Weeks start on **Monday**.
- **Backup file** (built format, keep it): `{ app: 'gym-app', backupVersion: 1, exportedAt, customExercises, seedOverrides, tables: { exerciseNotes, sessions, entries, sets, felt, pain, bodyLogs, kv } }`. Derived tables (`entryStats`, `suggestions`) and `seedVersion` are excluded. Import replaces everything after confirmation, re-seeds, then re-applies overrides.

### 2.5 Visual identity ("plates") — keep it consistent

- Day colours: **push red, pull blue, legs yellow, core grey**, set by `data-day="push|pull|legs|core"` on a wrapper, which defines `--day` and `--on-day`. Never pass colours as props.
- Light theme = chalk; dark theme = rubber-floor charcoal. All colours come from CSS variables / Tailwind names in `src/index.css`. **No hex values in components.**
- The plate disc is the one bold element. Everything else is quiet: flat surfaces (`bg-surface`, `bg-raised`), hairline borders (`border-line`), muted secondary text (`text-muted`).
- Numbers always use the `num` utility (Big Shoulders Display). Weights print with at most one decimal and no trailing zero (`62.5 kg`, `60 kg`) via `formatKg`.
- Sheets slide up from the bottom (`ui/Sheet`). Destructive actions use `ConfirmDialog`.
- Copy is plain and specific, sentence case, active verbs. Buttons say what happens ("Log set", "Save a backup"). Empty states tell you what to do next. Errors say what went wrong and how to fix it, without apologising.

---

## 3. How to work (every milestone)

### 3.1 The loop

1. **Orient.** Read the files in section 1, and sections 0–5 of this file. Run `npm test` and `npm run typecheck` to confirm a green start. If anything is red before you change code, stop and report it.
2. **Plan, then stop.** Reply with:
   - the milestone and the spec sections you read;
   - a list of files you will create or change, one line each on why;
   - new types, tables, indexes, constants and their values;
   - every decision you had to make where the spec is silent, with your choice;
   - the tests you will write;
   - anything you think is wrong or risky in this brief.

   **Wait for the user's OK.** If the user says "go" or "OK", continue.
3. **Tests first for domain logic.** Write failing tests in `tests/` for every new pure function, using small fixtures in `tests/fixtures/`. Then implement until they pass.
4. **Data layer.** Add repo functions with tests in `tests/data.test.ts` (or a new `tests/<area>.data.test.ts`) using a fresh `GymDB` per test.
5. **UI.** Build screens and components. Keep each file focused; split a screen when it passes about 250 lines.
6. **Verify** (section 3.4). Fix everything.
7. **Report and record** (section 3.5). Then stop. Do not start the next milestone in the same session.

### 3.2 Non-negotiable rules

- Never lose user data. Never change `version(1)` in `db.ts`. New tables or indexes go in `this.version(n)` with an `.upgrade()` that keeps existing rows. Write a migration test that opens a version-1 database with data, upgrades it, and checks nothing was lost.
- `src/domain/` stays pure. Every exported domain function has tests.
- Every threshold is a named constant in `src/domain/constants.ts`, using the names in spec Part 5.4 where one exists.
- All weights are numbers in kg. Formatting happens only in `domain/format.ts` or components.
- Do not add a library unless this brief names it. Named here and allowed: `recharts` (M4). `fflate` is allowed in M8 only after you ask (section M8). Anything else: ask first.
- Mobile first: design for 390 × 844 and check 360 × 740. Tap targets at least 48 × 48 px. Main controls in the lower 60% of the screen. Portrait only.
- Every visual change is checked in **light and dark**.
- Accessibility: every interactive element is a real `button`/`a`/`input` or has `role` and an accessible name; focus is visible; colour is never the only signal.
- Performance: screen changes feel instant (< 200 ms); charts render in < 500 ms with 750 sessions (M4/M10 check this).
- Don't stub. If something is out of scope, leave a clean extension point and say so in the report; never fake a feature with placeholder numbers.
- Keep existing tests passing. If a test must change because behaviour changed on purpose, say which and why in the report.

### 3.3 Styling rules learned the hard way

- Any global element style (`button`, `a`, `body`, `input`) goes inside `@layer base`. An unlayered global rule beats Tailwind v4 utilities and silently broke button text colour once. Custom utilities use `@utility`.
- Use the existing tokens. If you need a new colour (for example amber for "felt", red for "pain", a heat-map ramp), add it as a CSS variable in **both** themes in `src/index.css` and map it in `@theme inline`.
- SVG drawings (equipment, body map, pictograms) use CSS classes for colour, never inline hex.

### 3.4 Verification (all must pass before you report)

```bash
npm test
npm run typecheck
npm run build
npm run preview -- --port 4173   # in a second terminal, or background it
npm run e2e                      # default ends in dark
SCHEME=light npm run e2e
```

- **Extend `scripts/walkthrough.mjs`** for every milestone with the new user-visible flows (add steps, never delete existing ones). It must stay free of console errors.
- **Look at the screenshots.** The walkthrough saves them (default folder: the OS temp folder, `gym-shots`). Open the new ones with your image-reading tool and check layout, contrast, truncation and empty states in both themes. Fix what looks wrong.
- If Chrome is not available on this machine, say so and list the manual checks the user should do on the phone instead.

### 3.5 Report and record (end of every session)

1. Update `docs/PROGRESS.md`: tick the milestone's items, add decisions to the decisions log (date, decision, reason), add known issues.
2. Update the **Current status** section of `CLAUDE.md`.
3. Reply with this report:

```
## M# — <name>: done | partly done
What you can try on the phone: <3–6 bullets, in plain words>
Changed files: <grouped list>
Tests: <before → after count>, typecheck, build, e2e light/dark: <pass/fail>
Decisions I made: <bullets>
Not done / known issues: <bullets, or "none">
Suggested commit message: "<type>: <summary>"
Next milestone: <M# — name>
```

4. Do not commit unless the user asks. When asked, commit with the suggested message.

### 3.6 When to ask, and when to just decide

- **Decide yourself** (and log it in PROGRESS.md) when the spec is silent and the choice is easy to change later: a layout detail, a label, a default value, the exact chart colour.
- **Ask** when the choice would change stored data, delete data, add a library, change an existing behaviour the user already uses, or contradict the spec. Ask in the plan step, with your recommended option first.

---

## 4. Where the built app differs from the spec (follow this)

The spec was written before the code. These are the reconciliations; follow them instead of the spec where they conflict.

| Topic | Spec says | Built app does | What to do |
| --- | --- | --- | --- |
| Home | "Start workout" button → day picker with four buttons | Three plate discs on Home act as the day picker | Keep the discs. Add a fourth, smaller "Other" option under them (grey, `data-day="core"` colours) that opens the picker in "Everything" scope and starts a session with `day: 'other'`. Add the spec's day-picker extras to the discs (M1.5). |
| Set logger | A list of pre-filled set rows, each ticked with ✓ | One "draft" row with steppers and a big **Log set** button; logged sets list above | Keep the draft model: it already gives one tap per repeated set. Add the spec's features to it: set type chip, RIR chips, keypad on long-press, target card, L/R for unilateral, Mark pain (M1.5/M3/M5). The acceptance check "ticking three pre-filled sets takes exactly 3 taps" means "three taps on Log set". |
| Auto warm-up | Below 60% of the entry's heaviest set becomes warm-up when the entry completes | Manual warm-up checkbox | Add the automatic rule when the session finishes (only for sets whose `typeSource` is `auto`). Keep the manual toggle, which sets `typeSource: 'manual'`. |
| Backup format | `schemaVersion` + `data{…}` | `backupVersion` + `tables{…}` | Keep the built format. When you add data (profile, gym, photos metadata), it goes in `kv` or `tables` and the import still accepts older files. Bump `backupVersion` only if old files can no longer be read as-is, and keep importing version 1. |
| Settings shape | `rirEnabled, keepAwake, countVolumeByFelt, targetOverrides, lastBackupAt, lastWeeklyRunAt` | `theme, rirEnabled, keepAwake, lastBackupAt` | Extend `Settings` and `DEFAULT_SETTINGS` as each milestone needs a field. `getSettings` already merges defaults, so no migration is needed. |
| Profile and gym profile | Stored in `kv` as `profile` and `gym` | Not built | Build in M5 (gym profile is needed by `nextLoad`) and M6/M7 (profile and goal). Store in `kv`. |
| Exercise icons | Movement-pattern pictogram + equipment badge (`iconKey`) | Equipment drawings (`apparatus`) with corner badges | Keep the equipment drawings as the main thumbnail everywhere. Add movement pictograms in M9 as a second picture ("How it moves") on the info sheet and logger. |
| IDs | `crypto.randomUUID()` | `newId()` | Always `newId()`. |
| Session "Other" | Day picker option | Session type `other` exists in types | Wire it as above. |

---

## 5. Milestone order

Build in this order. Each is one Claude Code session. The IDs match `docs/PROGRESS.md`.

| # | Name | Depends on |
| --- | --- | --- |
| M1.5a | Choosing and starting (day choice, picker, your own exercises) | — |
| M1.5b | Logging and finishing (session, logger, finish, history) | M1.5a |
| M2 | Calculations and entry statistics | M1.5b |
| M3 | Body map: felt and pain | M2 |
| M4 | Progress views and charts | M2, M3 |
| M5 | Suggestion engine and targets | M2, M3, M4 |
| M6 | Weekly analysis, heat maps, body weight goal | M4, M5 |
| M7 | Settings, safety and data tools | M5, M6 |
| M8 | Progress photos, PR wall, monthly recap | M2, M4 |
| M9 | Movement pictograms ("How it moves") | — (can run any time after M1.5b) |
| M10 | Polish, performance and release | all |

---
## M1.5 — Finish the logging core (two sessions: M1.5a and M1.5b)

**Goal.** Close every gap between the built logging flow and spec Parts 1 and 2, so logging is complete before any calculation is built on top of it.

**Split.** This milestone is too big for one session, so it runs as two:
- **M1.5a — Choosing and starting:** "Day choice (Home)", "Exercise picker" and "Your own exercises" below, plus their tests and acceptance checks.
- **M1.5b — Logging and finishing:** "Session screen", "Set logger", "Finishing" and "History" below, plus their tests and acceptance checks.

Each half follows the full loop in section 3.1 and ends with its own report and PROGRESS.md update.

**Read:** build-spec Part 1 (all), Part 2 (all), Part 6.1 (`ExerciseNote`, `SetRow`, `BodyLog`); logic.md sections 4 and 5.

### Build

**Day choice (Home)**
- Each disc shows "Last: Tue 4 Nov · 6 exercises" or "Not done yet" (keep current styling; extend the sub-line).
- **Suggested next** badge on the disc after the last finished Push/Pull/Legs session, rotation Push → Pull → Legs → Push. Other sessions don't move it. Domain: `suggestNextDay(finishedDaysNewestFirst: SessionDay[]): Day | null` in `domain/session.ts`. It skips `'other'` entries, finds the newest Push/Pull/Legs day and returns the next in the rotation; null when there is none.
- **Same as last time** link under each disc that has history: starts a session with the exercises of the last session of that day, same order, skipping the picker.
- **Other**: a smaller grey option under the discs (section 4). Opens the picker in "Everything" scope; the session's `day` is `'other'`. "Your usual" for Other uses the last 4 Other sessions.
- **Stale workout:** when the app opens and the active workout's last logged set is more than `STALE_SESSION_HOURS = 6` hours old, show a dialog: "Finish yesterday's Push at 8:10 pm (the last set)?" — **Yes** finishes it with `endedAt` = last set time; **No** keeps it open. If it has no sets, offer **Discard**.

**Exercise picker**
- **Your usual** follows spec 1.2 exactly: exercises in at least 2 of the last 4 sessions of this day type, ordered by their median position in those sessions; hidden until 2 sessions of that type exist; exercises from another day type logged twice on this day type appear too. Replace `rankUsual`'s count-only ranking with `usualExercises(sessions, entriesBySession, day)` in `domain/session.ts`. Update `USUAL_LOOKBACK_SESSIONS` to 4 and add `USUAL_MIN_SESSIONS = 2`.
- **Select usual** button ticks every usual exercise that is not already ticked, appending them after the ones already ticked, in usual order. Exercises already ticked keep their place. When all usual exercises are ticked, the button reads **Clear usual** and unticks only those.
- **Sorting inside a muscle group:** sessions in the last 56 days that included it (desc), then last date (desc), then library order (the current compound-first + library order is the fallback for a fresh install). Constant `PICKER_RECENT_DAYS = 56`.
- Row sub-line: "Last: 60 kg × 10 · 5 days ago" or "Not done yet". A small note symbol if a machine note exists.
- Groups start collapsed except the first and the one holding the most-used exercise (when a group is long; keep it simple: collapse groups with more than 8 rows).
- Tick order becomes the session order (check that this already holds).
- Search with no result shows **Add "<typed text>" as a new exercise**.
- **Info sheet** (`ExerciseInfoSheet`) adds: your last 3 sessions of this exercise ("Tue 4 Nov · 60 × 10, 10, 9"), and a placeholder-free slot where M3 puts the expected body map and M5 the target (render nothing until those exist).

**Your own exercises (spec 1.3)**
- New screen `/exercise/new?day=push&name=…` and `/exercise/:id/edit`, reached from the picker and from a new, simple **Settings → Exercises** section (a list of your own exercises and of hidden exercises). M1.5 adds only that section to the existing Settings screen; M7 regroups Settings later and keeps it.
- Fields and defaults exactly as the spec 1.3 table. Muscles: until M3 exists, use a grouped checklist of the 23 regions with Primary / Secondary / None per row; M3 replaces it with the body map in `select` mode. Equipment chooses the default weight step and the default `apparatus`: barbell → `barbell`, dumbbell → `dumbbells`, ez_bar → `ez_bar`, trap_bar → `trap_bar`, cable → `cable_station`, plate_machine → `plate_loaded_machine`, smith → `smith`, bodyweight → `floor_mat`, kettlebell → `kettlebell`, band → `band`, landmine → `landmine`, plate → `plates`. For `machine` there is no sensible default, so the user must pick the machine. The user can always change the main machine and add extras (bench, barbell…). The machine picker is a grid of `EquipmentGraphic`s with names.
- ID: `custom_<snake_name>_<4 random chars>`; never changes on rename. `source: 'custom'`.
- Validation: name (unique, case-insensitive), day, equipment, at least one primary muscle. Inline messages that say exactly what is missing.
- **Hide from lists** on any exercise (info sheet action). Hidden exercises still appear in search (with a "hidden" tag) and in Settings → Exercises → Hidden, where they can be unhidden. An exercise with logged sets can never be deleted; a custom one without sets can be.
- Custom exercises are already exported in the backup (`customExercises`); add a test that they survive export → wipe → import.

**Session screen**
- **Reorder** exercise cards by drag handle (pointer events, no library) with "Move up / Move down" buttons as the accessible fallback in a card menu.
- Removing a card that has logged sets asks first (check; add if missing).
- Each card shows progress ("2 sets") and a status: not started, in progress, or done ✓. Store done-ness as `Entry.doneAt?: IsoDateTime` (not indexed, so no migration), set by the logger's **Done · next exercise** button and cleared if another set is logged.

**Set logger**
- **Set type chip** on the draft: Working → Warm-up → Drop → Failure (cycles). Replaces the warm-up checkbox. Choosing it by hand sets `typeSource: 'manual'`.
- **RIR chips** (only when `settings.rirEnabled`): after **Log set**, show "RIR 0 · 1 · 2 · 3 · 4+" under the newest logged set; tapping one saves `rir`; they disappear when the next set is logged. Settings gets the toggle (off by default).
- **Keypad on long-press** of the weight or reps number (decimal for weight; 0–500 kg, 0–100 reps; seconds/metres for time and distance measures). Use a bottom sheet with a numeric keypad, not the phone keyboard.
- **Machine note** line under the equipment card ("Leg press 2 · seat 4"), tap to edit; `ExerciseNote.machineNote`. Show it in the picker row as the note symbol and on the info sheet.
- **One side at a time** (30 seed exercises are unilateral): reps are labelled "per side"; an **L/R differ** toggle splits the next set into two rows with `side: 'l'` and `side: 'r'`.
- **Done · next exercise** button at the bottom: sets `doneAt`, then opens the next card's logger (or returns to the session after the last card). M3 slides the felt map up at this moment.
- **Set note** on long-press of a logged set (inside `SetEditSheet`).
- **Keep screen awake** while a workout is open, using the Wake Lock API when `settings.keepAwake` (default on). Re-acquire on `visibilitychange`. Fail silently where unsupported.

**Finishing**
- On Finish: apply the automatic warm-up rule (`WARMUP_PCT = 0.60`; only `typeSource: 'auto'` sets; per entry, against its heaviest set) via a pure `autoWarmups(sets)` in `domain/session.ts`.
- **Body weight prompt** sheet after Finish: pre-filled from one function, `latestBodyweight(bodyLogs, today)` in `domain/`. For now it returns the latest log; M2 changes that function to return `bodyweightOn(today, bodyLogs)` (the 7-day average), so the prompt needs no other rework, ±0.1 kg stepper, **Save** / **Skip**. Saves a `BodyLog { id, date, weightKg }`. Type `BodyLog` properly in `types/` and the `bodyLogs` table.

**History**
- Each row: date, day, exercises, duration, and a PR badge when any entry has a new best (reuse `findNewBests`; M2 replaces it with `prFlags`).
- Opening a past workout shows the existing summary with **Edit**: change, add or delete sets, change set types. (Felt and pain editing arrive in M3.)

### Tests
- `suggestNextDay`, `usualExercises` (2-of-4 rule, median order, cross-day inclusion, hidden until 2 sessions), picker sort order, `autoWarmups`, custom-exercise ID and validation, stale-session detection (pure function taking `now`), reorder in the repo, machine notes, body log save, custom exercise backup round-trip.

### Acceptance checks (from spec Parts 1–2, adapted)
- Tapping Push lists all Push exercises (61 in seed version 2; compute the count from the seed in the test, don't hard-code it), grouped into Chest, Shoulders and Triceps.
- After 4 Push sessions, exercises done in 2 or more of them appear under Your usual, in their usual order; **Select usual** ticks them.
- Searching "curl" from Push finds every curl from every day.
- Same as last time starts a session with the previous session's exercises in the same order, without opening the picker.
- A custom exercise can't be saved without a name, a day, equipment and one primary muscle; once saved it appears in its day's list and survives export → wipe → import.
- With a history of 60 × 10, 10, 10, the logger pre-fills 60 × 10 and three taps on Log set record 60 × 10, 10, 10.
- Killing the app mid-workout and reopening shows the resume card with every logged set intact; after 6 hours the finish-yesterday dialog appears.
- A set logged at 40 kg when the entry's top set is 80 kg becomes a warm-up on Finish (unless set by hand).
- Wake lock is requested during a workout where supported (check in the walkthrough that no error is thrown).

**Out of scope:** targets (M5), body map (M3), charts (M4).

---

## M2 — Calculations and entry statistics

**Goal.** One trustworthy calculation module that every later screen and rule reads from, and stored per-entry statistics that keep charts fast.

**Read:** logic.md sections 5 (load types) and 6 (all); build-spec Part 4 intro, Part 6.1 (`EntryStat`), 6.3, 4.7.

### Build
- `src/domain/calc.ts` (move `epley`, `bestE1rm`, `topSet` here; keep `e1rm.ts` re-exporting for a while or update imports — your choice, say which):
  - `effectiveLoadKg(set, exercise, bodyweightKg | null): number | null` — implements the load-type table (logic 5): `total` → weight; `per_hand` → weight (per hand, used for progression and e1RM); `bodyweight` → `bwFactor × bodyweight + added` (null if `bwFactor` or body weight is missing); `assisted` → `bwFactor × bodyweight − assist` (null without body weight); `band` → null.
  - `setVolumeKg(set, exercise, bodyweightKg)` — load × reps, with `per_hand` × 2 when both hands work at once (not unilateral), unilateral rows without `side` count both sides (× 2), rows with `side` count once. Warm-ups give 0. Drop sets count. Time and distance measures give 0.
  - `epley(load, reps, rir)` valid only when `1 ≤ reps + rir ≤ E1RM_MAX_REPS`; a single rep at RIR 0 = the load.
  - `countsAsSet(set)`: working and failure → 1; drop → `DROP_COUNTS_AS_SET` (constant, default `false`); warm-up → 0.
  - `entryStat(entry, sets, exercise, bodyweightKg, earlierStats): EntryStat` — `workingSets`, `topLoadKg` (heaviest working/failure set, never drop), `bestE1rm` (working/failure only), `volumeKg`, `bestReps` (or best seconds/metres), `repsBySet`, `prFlags`.
  - **PR rules** (logic 6 table): weight PR (top load above every earlier entry), reps PR (more reps at exactly this load than any earlier entry at that load), e1RM PR, volume PR. The **first-ever entry of an exercise gets no PR flags** (otherwise everything is a PR on day one). Comparisons use stats strictly earlier by `date`, then by session start time.
  - `effectiveSetsByMuscle(entries with sets and exercises): Record<MuscleId, number>` — 1 per counted set for each primary muscle, 0.5 for each secondary (logic 6). Used by M4 and M6.
  - `trend(points: {date, e1rm}[], today): { pctPerWeek: number; label: 'improving' | 'flat' | 'dropping' } | null` — least-squares slope of the last `TREND_SESSIONS = 6` sessions' e1RM against days, converted to % per week of the mean e1RM; thresholds ±`IMPROVING_PCT_PER_WEEK = 0.25`. Null with fewer than 3 points. For exercises with no e1RM, use best reps/seconds/metres.
  - Change `latestBodyweight(bodyLogs, today)` (from M1.5b) to return `bodyweightOn(today, bodyLogs)`.
  - `bodyweightOn(date, bodyLogs): number | null` — 7-day average of weigh-ins on or before `date` (mean of logs in the 7 days ending that date; if none in that window, the latest earlier log; else null).
- Constants: `WARMUP_PCT`, `DROP_COUNTS_AS_SET`, `TREND_SESSIONS`, `IMPROVING_PCT_PER_WEEK`, `TREND_MIN_POINTS = 3`.
- **Type `EntryStat` and `BodyLog`** properly in `types/` and the Dexie tables (no schema change; the tables exist).
- Repo:
  - `recomputeStats(exerciseIds: string[], fromDate: IsoDate)` — recomputes stats for those exercises from that date onward (later PR flags can change).
  - `finishSession` computes stats for its entries (after the auto warm-up rule).
  - `updateSet`, `deleteSet`, adding sets to a past workout, and `deleteSession` call `recomputeStats` for affected exercises.
  - `rebuildAllStats()` — clears and recomputes everything; runs automatically after `importBackup` and from a Settings button "Rebuild statistics" (simple version now; M7 polishes Settings).
  - Query helpers for M4: `statsForExercise(exerciseId)`, `statsBetween(from, to)`.
- Replace `findNewBests` / `priorBestE1rm` in Summary and History with `prFlags` from stats (keep the badges and their wording: "New best").
- Progress tab: keep the simple list, but read from `entryStats` (latest best e1RM, trend label as text). Charts come in M4.

### Tests (fixtures in `tests/fixtures/`)
- Every load type, including missing body weight → null.
- e1RM boundary: reps + RIR = 10 valid, 11 null; RIR added correctly.
- **Spec example:** bench 60 × 10, then 62.5 × 8, then 62.5 × 10 → session e1RM 80.0, 79.2 (≈79.17), 83.3 (≈83.33).
- Warm-ups never counted anywhere; drop sets add volume but never top load or PR.
- PR flags: first entry none; weight, reps-at-load, e1RM, volume each flagged correctly; editing an earlier set changes a later entry's flags.
- Effective sets: 4 sets of barbell rows → lats 4, upper back 4, biceps 2, rear delts 2, lower back 2, forearms 2 (check against that exercise's seed muscles and adjust the expectation to the seed).
- Trend: rising, flat and falling series give the right labels.
- `bodyweightOn` with gaps.
- Repo: finish computes stats; edit recomputes; delete session leaves no orphan stats; export → wipe → import gives identical stats (compare arrays).

### Acceptance checks
- The spec e1RM example passes.
- Editing a set's weight changes that entry's stat and any later PR flags.
- Deleting a session leaves no orphaned entries, sets, marks or stats.
- Export → wipe → import → stats identical.

**Out of scope:** charts, rules, body map.

---

## M3 — Body map: felt and pain

**Goal.** The tappable dummy body — the feature the user cares about most. It must be pleasant to tap with a thumb, precise enough for small muscles, readable in both themes, and reused by five later features.

**Read:** build-spec Part 3 (all), Part 2.5, Part 6.1 (`FeltMark`, `PainMark`); logic.md sections 2, 3 and 8.

### The drawing
- New folder `src/components/bodymap/`: `shapes.ts` (path data), `BodyMap.tsx`, `BodyMapSheet.tsx`, `PainSheet.tsx`, `MuscleList.tsx`.
- Front and back views, each in a `viewBox` of about 200 × 440. **23 regions × left and right** as separate paths tagged `data-region` and `data-side`; **14 joint points** (`neck`, `lower_spine`, and left/right `shoulder`, `elbow`, `wrist`, `hip`, `knee`, `ankle`) as circles, visible in pain mode only. The region list and which view each sits on come from `SEED.muscleRegions` (`view: front | back | both`).
- **Source of shapes.** Option A (spec's recommendation): `react-body-highlighter` (MIT). Install it temporarily, confirm the licence in `node_modules`, copy its polygon data into `shapes.ts`, save its licence text to `public/licenses/react-body-highlighter.txt`, then uninstall it — we do not ship the library. Split and add shapes per the spec 3.1 table (upper/lower chest split, side delts, rotator cuff, traps/upper back/lats split, hip flexors, tibialis). Option B: draw all shapes yourself. Choose A if the package installs; say which in the plan.
- The figure should read as a neutral, athletic, gender-neutral silhouette with clear muscle borders; it must look intentional next to the equipment drawings (same line weight family, theme tokens for fills and strokes).
- A test asserts: every `MuscleId` has at least one left and one right shape on the view(s) its region says; all 14 joints exist; no unknown IDs.

### Component (`BodyMap`)
- Props exactly as spec 3.2 (`view`, `mode`, `expected`, `felt`, `pain`, `heat`, `selection`, `onMuscleTap`, `onJointTap`).
- Layer order and look as spec 3.3. New tokens in both themes: `--felt-light`, `--felt-strong` (amber), `--pain` (red), `--expected` (blue outline), heat ramp `--heat-0..3`. Strong felt also gets a thicker edge; pain markers carry their number.
- Tap behaviour per mode, spec 3.4. Hit areas: an invisible 10 px stroke on each shape; small regions drawn last.
- Zoom: double-tap or pinch to 2×, drag to pan, a reset button. Pointer events, no library.
- Accessibility: each shape focusable with `role="button"` and a label like "Upper chest, left, felt strong".
- **List view** (`MuscleList`): the 23 regions grouped Chest, Shoulders, Arms, Back, Core, Legs, each with a None / Light / Strong control; in pain mode, muscles and joints with **Add pain**.

### Wiring
- **Felt.** `FeltMark` typed and stored in `felt`. When the user taps **Done · next exercise** for an entry that has sets, `BodyMapSheet` slides up pre-filled from expected: primary = strong (2), secondary = light (1). **Looks right** saves the defaults with `source: 'default'`; any change saves `source: 'edited'`; **Skip** saves nothing. A "Felt" button on the logger reopens it. History edit can change felt marks.
- **Pain.** **Mark pain** button on the logger and session screen opens the map in pain mode. `PainSheet` fields and the soreness note per spec 3.5. `PainMark` typed and stored in `pain` (`side: null` for neck and lower spine). Severity 3 or tingling shows the safety message immediately (the S1 rule arrives in M5; for now call a small pure function `painSafetyMessage(mark)` that M5's S1 reuses).
- **Swap avoids painful joints.** Pass joints with a pain mark of severity ≥ 2 in the last 14 days (constant) to `suggestSwaps` as `avoidJoints`, and say so in the swap sheet subtitle ("Avoiding exercises that load your right knee").
- **Display mode** in the info sheet and logger: the expected map (solid primary, dashed secondary).
- **Muscle page** `/muscle/:id` (spec 3.7): label, group, exercises that train it (primary first, then secondary; your logged ones first with last date), pain history for the region. The weekly sets bar and trend arrows arrive in M4/M6; leave a clean slot.
- **Custom exercise form** switches its muscle checklist to the body map in `select` mode.
- **Backup:** felt and pain are already in `tables`; add round-trip tests.
- Deleting a session deletes its felt and pain marks (check `deleteSession`).

### Tests
- Felt cycle (none → light → strong → none, both sides together); default felt from expected; `source` set correctly.
- Pain mark shape for right knee: `{ kind: 'joint', locationId: 'knee', side: 'r', severity }`.
- `painSafetyMessage` for severity 3 and tingling; nothing for mild.
- Swap excludes exercises whose `jointStress` includes a recently painful joint.
- Shape coverage test (above).

### Acceptance checks (spec Part 3)
- All 23 regions are tappable on a 360 px screen (zoom allowed) and all reachable through the List view.
- Felt mode: tapping the left upper chest twice sets both sides to strong.
- A pain mark on the right knee saves `locationId: 'knee'`, `side: 'r'` and its severity.
- Bench press in display mode: mid/lower chest solid, upper chest, front delts and triceps dashed (check against the seed's muscles for `barbell_bench_press`).
- In heatmap mode a region with 0 sets is grey (test with a fixed `heat` prop; real data comes in M4).
- The map renders in under 100 ms (measure in the walkthrough with `performance.now()` around the sheet opening).

**Out of scope:** heatmap data (M4/M6), felt rule F1 (M5).

---
## M4 — Progress views and charts

**Goal.** Answer "am I getting stronger on each exercise, what have I changed, and is my training balanced?" at a glance, fast, with honest empty states.

**Read:** build-spec Part 4 (all); logic.md sections 6, 9 (definitions of push/pull sets), 11 (body weight maths).

**Library:** `npm i recharts`. Wrap it in a few small chart components in `src/components/charts/` so screens never import Recharts directly. All colours from CSS variables (`stroke="var(--day)"`, grid lines `var(--line)`, text `var(--muted)`), numbers in the `num` font. Axis labels carry units ("kg", "sets"). No chart junk: no 3D, no gradients, no legends when a direct label works.

### Build
- **Progress screen** with five tabs (spec 4): **Exercises · Muscles · Balance · Body weight · Feed**. Use a horizontally scrolling tab bar that fits 360 px. Keep the active tab in the URL (`/progress/exercises` etc.) so Back works.
- **Exercises tab (4.1):** every logged exercise, most recent first, filter chips Push / Pull / Legs / Core / All. Row: `ExerciseThumb`, name, an 8-session e1RM **sparkline**, trend badge ("Improving +1.2%/wk", "Flat", "Dropping"; from `trend()`), last top set. Stalled exercises get an amber dot once M5's G1 exists — leave the hook.
- **Exercise detail `/progress/exercise/:id` (4.2):** header (thumb, name, day, cue; target card slot for M5); main chart: x = date, y = kg; line = session e1RM, dots = top-set load, star marker on PR sessions, shaded deload weeks (`Session.isDeload`); toggle to **Volume** (bar per session); range chips 4w / 12w (default) / 6m / 1y / All; tapping a point shows the date and sets. Non-e1RM exercises chart best reps, seconds or metres. **Records:** the four PR types with value and date, then a "rep records" table (best reps at every load used). **Recent sessions:** last 10 ("Tue 4 Nov · 60 × 10, 10, 9", RIR if logged). **How it feels:** expected body map beside the personal map (average of the last 5 edited felt entries; strong = 2, light = 1, averaged and rounded). **Pain history** on this exercise; machine note and form note. Empty: "Log this exercise twice to see your progress line."
- Tapping an exercise name in History, the summary, the PR badges and the lifts list opens this detail.
- **Muscles tab (4.3):** body map in `heatmap` mode with Volume / Felt / Pain switch and week selector (this week, last week, 4-week average). Levels per spec 3.6, computed by a pure `heatLevels(...)` in `domain/heat.ts` from `effectiveSetsByMuscle`, region targets (`targetMin/targetMax` from the seed, overridable later in M7), felt marks and pain marks. Below the map, the 23 regions with effective sets vs target range. Tap → muscle page, which now gets its weekly sets bar and trend arrows.
- **Balance tab (4.4):** sessions per week (stacked bars Push/Pull/Legs/Other, 8 weeks); sets per muscle this week (horizontal bars with the target range shaded, grouped); push vs pull weekly sets (two lines, current ratio printed). Push sets = chest + front delts + triceps; pull sets = lats + mid back + rear delts + biceps (logic 9). Leave a slot for W3 findings (M5/M6).
- **Body weight tab (4.5):** weigh-ins as dots, 7-day average line, goal band (once M6 adds the goal; leave the hook); ranges 4w / 12w / 1y; current 7-day average, change vs last week (kg and %); relative strength (e1RM ÷ body weight) for up to 4 lifts, defaulting to the four most-logged compound lifts; measurements (waist, chest, arm, thigh) with last value and sparkline; **+ Weigh-in** sheet (0.1 kg stepper, pre-filled). Measurements entry sheet too (cm, optional fields).
- **Feed tab (4.6):** `buildFeed(history, today)` in `domain/feed.ts`, pure, not stored. Events and rules exactly as the spec table (new exercise, weight up, weight down ≥ 5% outside deload, dropped, back again, PR, rep range changed, deload start/end, pain first/recurring, body weight ±1 kg over 4 weeks). Grouped by week (Monday start), newest first. Filter chips All · Changes · Records · Health. Each event links to its exercise, muscle or day.
- **Home:** replace nothing yet; add the **+ Weigh-in** button with the current 7-day average (spec Home item 5).
- **Dev-only sample data.** Add `scripts/sample-history.ts` (or `src/dev/sampleHistory.ts` used only under `import.meta.env.DEV`) that generates realistic data: 12 weeks of PPL, progressive loads with noise, a few stalls, a deload week, some felt and pain marks, weigh-ins. Settings shows **Load sample data (dev only)** behind `import.meta.env.DEV`, with a confirmation that it replaces everything. It must never appear in a production build (add a test or a build check).
- **Speed (4.7):** build a 750-session fixture and a test that the data functions for each chart complete in well under 500 ms in Node; in the walkthrough, time the Progress tab with sample data.

### Tests
- Spec example: 60 × 10, 62.5 × 8, 62.5 × 10 → chart data 80.0, 79.2, 83.3 and the feed contains "Bench press +2.5 kg (60 → 62.5)".
- Dropped rule fires once on day 21 after ≥ 3 sessions in the previous 56 days; back-again after 21+ days.
- 7-day average equals the mean of that week's weigh-ins.
- Sets per muscle counts secondary as 0.5.
- `heatLevels` for each mode and level boundary.
- Every chart component renders an empty state with no data.

### Acceptance checks (spec Part 4)
- The spec bench example shows e1RMs 80.0, 79.2, 83.3 and the feed line.
- The dropped event appears once.
- Body weight 7-day average is correct.
- Sets per muscle counts secondary muscles as 0.5.
- Every chart has an empty state instead of a blank area.
- With 750 sessions of sample data, each Progress tab renders in under 500 ms on the dev machine.

**Out of scope:** suggestions and goal band logic (M5/M6).

---

## M5 — Suggestion engine and targets

**Goal.** The app tells the user exactly what to do next time and why, using fixed, testable rules. Safety first, never more than three things on Home.

**Read:** build-spec Part 5 (all), Part 2.3 (pre-fill with targets), Part 2.2 item 3; logic.md sections 7, 8, 10 (and 9, 11 for the rule definitions you stub to M6).

### Build
- **Gym profile** (needed by `nextLoad`): `GymProfile { barKg, smallestPlateKg, dumbbellsKg: number[], kettlebellsKg: number[], defaultStackStepKg }` in `kv` key `gym`. Defaults: bar 20, smallest plate 1.25, dumbbells 2.5 to 50 in 2.5 steps, kettlebells 8, 12, 16, 20, 24, 28, 32, stack step 5. A **Settings → My gym** screen to edit them (dumbbell list as editable chips). Per-exercise stack step via `ExerciseNote.stackStepKg` (editable next to the machine note). Include the gym profile in the backup (it is in `kv`).
- `src/domain/loads.ts`: `nextLoad(current, exercise, gym, direction: 'up' | 'down', steps = 1)` and `roundToAchievable(kg, exercise, gym, mode: 'down' | 'nearest')`. Barbell / EZ / trap bar: bar + pairs of plates → step 2 × smallest plate. Dumbbell: the gym's dumbbell list. Kettlebell: its list. Machine / cable: the exercise's `stackStepKg` or the gym default. Plate-loaded / landmine / plate: 2 × smallest plate (or the exercise's step). Bodyweight added load: smallest plate steps. Assisted: one stack step **down** is progress. This is the **only** place that knows what loads exist; the logger steppers switch to it too (replacing `stepValue` + `weightStep` for weights).
- `src/domain/rules/` — one file per rule plus `engine.ts`:
  - Types exactly as spec 5.2 (`RuleId`, `Rule`, `RuleContext`, `Finding`, `Target`). `HistoryIndex` is a pre-built, read-only index (entries with sets and stats by exercise, felt and pain marks, body logs, sessions) built by the repo and passed in.
  - `computeTarget(exercise, lastEntries, gym, today)` follows spec 5.3 / logic 7 top to bottom (calibrating, P5 break, P4 too light, P3 after jump, P3 below twice, P1 all at top with the 10% jump guard and RIR-0 twice rule, P2 add reps). Returns `Target | null` plus the rule id and `why` items.
  - Rules S1, S2, S3, P1–P5, G1, G2, F1, I1 fully in this milestone. W1–W4 and B1 are **defined** here (types, constants, message templates, engine registration) but their `evaluate` is implemented in M6 — if you have time, implement them now and say so.
  - `runRules(ctx, ruleIds)` merges findings and returns them; the repo writes them to `suggestions`, replacing the same `ruleId + targetId`.
  - Dismiss = snooze the fingerprint for `SNOOZE_DAYS = 14`; a changed fingerprint shows again.
  - Message templates beside each rule, with named slots; weights through `formatKg`. Safety messages always end by advising to get persistent or sharp pain checked by a professional and never name a diagnosis.
  - All constants from spec 5.4 in `constants.ts`, with those names and values.
- **When rules run** (spec 5.1), from the repo/app shell: pain mark saved → S1 (banner immediately); session finished or edited → S2, S3, P1–P5, F1 for those exercises, G1, I1; app opened → G2, P5, and the weekly rules if a new Monday has passed since `settings.lastWeeklyRunAt` (store it).
- **UI:**
  - **Target card** in the logger (spec 2.2 item 3): "Target: 62.5 kg × 6–10. Last time you hit 10, 10, 10 at 60 kg." with **Why?** opening a sheet listing the `why` items and the rule's one-line explanation.
  - **Pre-fill with targets** (spec 2.3): working sets use the target weight; reps = bottom of range after P1, last + 1 below the top for P2, otherwise last time. Update `draftFor` (keep its existing behaviour when there is no target) and its tests.
  - **Home:** up to `MAX_HOME = 3` suggestion cards, safety first, then priority, then newest; dismiss with a swipe or an ✕.
  - **Session summary:** next target per exercise, new PRs (I1), pain findings.
  - **Exercise detail:** target card, G1 stalled message with the plateau step, F1 felt mismatch. Exercises list gets the amber stalled dot.
  - **S1 banner** appears on the current screen as soon as a severity-3 or tingling pain mark is saved.
  - At most `MAX_PER_EXERCISE = 1` suggestion shown on an exercise row.

### Tests (fixtures in `tests/fixtures/rules/`)
- One positive and one negative test for every rule (all 17 — W1–W4 and B1 may be marked `it.todo` only if their implementation is deferred to M6, and must be listed in the report).
- `computeTarget`: one test per decision-table row.
- **Property test** (a simple loop over many random cases is fine; no library): every target weight is achievable with the gym profile.
- Snapshot tests for every message template.
- `nextLoad` for each equipment type, including the dumbbell gap case.

### Acceptance checks (spec Part 5)
- Bench 60 × 10, 10, 10 on 6–10 with a 1.25 kg smallest plate → target 62.5 kg for 3 × 6–10 (P1).
- Dumbbell lateral raise 6 kg × 20, 20, 20 on 12–20 with dumbbells 6 then 8 kg → target stays 6 kg and asks for 22 reps.
- A severity-3 pain mark shows the S1 banner before leaving the screen.
- A dismissed finding does not reappear for 14 days unless its fingerprint changes.
- No more than 3 suggestions on Home, ordered by priority.
- Every rule has a passing positive and negative test.
- With a P1 target of 62.5 kg on a 6–10 range, the logger pre-fills 62.5 × 6.

**Out of scope:** weekly report screen and heat map on Home (M6).

---

## M6 — Weekly analysis, heat maps and body weight goal

**Goal.** Once a week the app looks at the whole picture — volume per muscle, balance, frequency, body weight trend — and says what to add or change.

**Read:** logic.md sections 9 and 11; build-spec Home section, Part 3.6, Part 4.3–4.5, Part 5 (W1–W4, B1, G2).

### Build
- **Profile and goal:** `Profile { heightCm?, birthYear?, sex?, goal: 'gain' | 'lose' | 'maintain', goalSetOn }` in `kv` key `profile`. **Settings → Me and my goal** screen. Changing the goal changes the band from that day on.
- Implement W1 (region under target → suggest 2–4 more sets on its next day, from the user's own most-used exercises for it), W2 (0 sets for `NEGLECT_DAYS = 10`), W3 (balance ratios over `BALANCE_WEEKS = 2`: pull/push < 0.8, rear/front delts < 0.33, hams/quads < 0.6, day imbalance 2:1 over 4 weeks), W4 (below target 3 weeks with one day a week → consider PPL twice), B1 (2-week average rate outside the goal range: gain +0.25% to +0.5%/wk, lose −0.5% to −1%/wk, maintain ±0.25%/wk), and finish G2's inputs (weeks since last deload, dropping exercises, pain sessions).
- **Deload week:** when the user accepts a G2 suggestion, sessions for the next 7 days are marked `isDeload: true`; a **This is a deload week** toggle on the session screen too. Charts already shade deload weeks (M4).
- **Weekly report** `/report/:weekStart` (Monday): sessions by day type; effective sets per region vs target (front/back heat map + list); the 3 fastest-improving exercises; stalled exercises; new PRs; pain marks; body weight trend vs goal; the week's W/B findings. A pure `buildWeeklyReport(history, weekStart, settings, profile)` in `domain/weekly.ts`. Past weeks are reachable from a list.
- **Home** now matches the spec order under the discs: suggestion cards (≤ 3); **This week** small front-and-back heat map with sessions so far (tap → report); **Last session** (date, day, exercises, PRs); **+ Weigh-in** with 7-day average; backup reminder after 7 days without a backup (M7 wires the action; show the card now).
- **Body weight tab:** goal band drawn forward from `goalSetOn`, and the rate line "+0.3% a week, goal +0.25% to +0.5% ✓".
- **Day picker hint (W1):** a small line under a disc when a region of that day is under target ("Hamstrings low this week").
- **Felt heat map** and **pain heat map** modes now use real data (levels per spec 3.6, including the recurring outline at 3+ marks).

### Tests
- A fixture month of training (put it in `tests/fixtures/month.ts`) produces the expected weekly report: exact set counts per region, the right W1/W2/W3 findings, correct fastest-improving list.
- Each W rule and B1 positive and negative; boundary values at the thresholds.
- Week boundaries: Monday start, local time, a session at 11:30 pm Sunday belongs to the previous week.

### Acceptance checks
- The fixture month gives the expected weekly report (write the expected values into the test first, by hand, from logic.md rules).
- Home shows the This week heat map; a region with 0 sets is grey.
- B1 fires when the 2-week average rate is outside the goal range and not when inside.

**Out of scope:** settings screens beyond profile/goal and gym (M7).

---
## M7 — Settings, safety and data tools

**Goal.** Everything needed to trust the app with years of data: backups that are easy and nagging when overdue, storage that the phone won't clear, control over exercises and targets, and an install prompt.

**Read:** build-spec Part 6.3–6.5, Part 2.4 (RIR), 2.8 (wake lock), Home item 6; logic.md section 9 (targets editable).

### Build
- **Settings layout**, grouped with clear headings: Appearance (theme — exists); Workout (RIR chips, keep screen awake, rest timer length — default 120 s, 60–300); Me and my goal (M6); My gym (M5); Exercises (custom exercises list, hidden exercises with **Unhide**, per-exercise rep range override with reset); Muscle targets (23 regions, edit weekly min/max sets, reset to defaults → `settings.targetOverrides`); Count volume by what I feel (spec logic 8, off by default; only applies to exercises with ≥ 3 edited felt entries); Your data (save backup, restore, **Export sets as CSV**, **Rebuild statistics**, Protect my data, storage used); Photos (M8); About; Danger zone (delete everything).
- **Backup polish:** restore shows counts first ("412 workouts, 9,870 sets, 35 weigh-ins") and asks to confirm; after import it rebuilds statistics and re-runs rules. `lastBackupAt` updates on save. **Backup reminder** card on Home after `BACKUP_REMINDER_DAYS = 7` without a backup, with a **Save a backup** button. Use the Web Share API with the file (`navigator.share({ files })`) when available so it can go straight to Drive or email; fall back to download.
- **sets.csv** export: one row per set — date, day, exercise, set number, type, weight kg, reps, seconds, metres, RIR, note. Quote fields properly; test it with a comma and a quote in a note.
- **Install banner:** listen for `beforeinstallprompt`; show a dismissible card on Home ("Install Gym App on your phone for full-screen use and safer storage"). On iOS (no event), show the Share → Add to Home Screen hint once. Remember dismissal in `kv`.
- **Update prompt:** when the service worker has a new version, show "New version ready — Reload" (vite-plugin-pwa's `registerSW` `onNeedRefresh`), instead of silent auto-update mid-workout. Never reload while a workout is open without asking.
- **Storage:** show used/available (`navigator.storage.estimate`) and whether persistence is granted.
- **Error safety net:** a top-level React error boundary with "Something went wrong on this screen" + **Go home** + **Save a backup** (so data can always be rescued), and log the error to the console.

### Tests
- CSV escaping; backup counts; reminder timing (pure function with `today`); target overrides used by `heatLevels` and W1; rebuild statistics equals incremental statistics on the sample data.

### Acceptance checks
- Export → delete everything → import gives identical sessions, sets, felt, pain, body logs, notes, settings, profile, gym and identical charts.
- The backup reminder appears after 7 days and disappears after saving.
- Hidden exercises vanish from lists, still appear in search, and can be unhidden.

---

## M8 — Progress photos, PR wall and monthly recap

**Goal.** Motivation without clutter: see the body change, see every record in one place, and get a monthly summary.

**Read:** build-spec Part 7.5 and 7.6 (the full brief), Part 6.2 (migrations).

### Build
- **Dexie version 2** adding `progressPhotos: 'id, date, pose'` with an upgrade that keeps all data. Migration test from a populated version-1 database.
- **Photos** exactly per spec 7.5: capture flow (front, side, optional back) with `<input type="file" accept="image/*" capture="user">` (offer environment camera too), resize in the browser to a 1280 px long edge, JPEG quality 0.8 (canvas / `createImageBitmap`), store the `Blob`. Date editable, body weight pre-filled from the 7-day average. A pose outline overlay guide while taking the photo is a nice touch if the browser allows a live preview — otherwise show a short tip ("Same spot, same light, relaxed, phone at chest height").
- **Photos screen** (Progress → Photos): a timeline of photo sets; **Compare**: pick two dates and a pose → side by side with dates and the body weight difference. Use object URLs and revoke them on unmount.
- **Reminder** card on Home when the last photo set is older than `settings.photoIntervalWeeks` (2, 3 or 4; default 4).
- **Photo backup:** photos are not in the JSON backup. **Save photos** creates a zip (photos + a small JSON index). This needs a zip library: **propose `fflate` in your plan and wait for the user's OK.** Restore photos from that zip. **Delete everything** also deletes photos and says so.
- **Privacy:** photos never appear outside the Photos screens, are never shared, never included in recap images.
- **PR wall** (Progress → Records): per spec 7.6 — one card per trained exercise with heaviest set, best e1RM and most reps at the current top weight, each with its date; sorted by most recent record; **New** badge for 14 days. It reads `EntryStat.prFlags` and the same functions as the summary badges so they never disagree (write a test that compares them on the sample data).
- **Monthly recap** (`/recap/:yyyy-mm`, list under Progress → Recaps; Home card from the 1st to the 7th): workouts, sets and volume vs the previous month, workouts per day type, number of new records, the lift with the biggest e1RM gain, the most-trained muscle, the longest gap between workouts. Months with fewer than 4 workouts show numbers without comparison wording. Pure `buildMonthlyRecap(history, month)` with tests. The recap is designed like a single proud poster-like card in the app's plate style (this is the one place to be bold).

### Acceptance checks (spec Part 7)
- Two photos from different dates compare side by side.
- The PR wall and recap match the summary badges, and survive export → wipe → import (photos via their own zip).
- Upgrading from a version-1 database keeps every record.

---

## M9 — Movement pictograms ("How it moves")

**Goal.** The user doesn't know every exercise by name. Next to the machine drawing, show a simple figure doing the movement, so he can recognise it at a glance.

**Read:** logic.md section 4 ("Icons"), build-spec Part 6.1 (`pattern`, `iconKey`), `src/components/equipment/drawings.tsx` for the drawing style.

### Build
- `src/components/movement/pictograms.tsx`: one SVG per movement **pattern** — there are 43 in the seed: `anti_extension, anti_lateral, anti_rotation, back_extension, calf_raise, carry, core_flexion, dip, elbow_extension, elbow_flexion, external_rotation, face_pull, fly, hang, hinge, hip_abduction, hip_adduction, hip_extension, hip_thrust, knee_extension, knee_flexion, leg_press, leg_raise, lunge, press_decline, press_horizontal, press_incline, press_vertical, pulldown, pullup, pushup, raise_front, raise_lateral, raise_y, rear_fly, rotation, row, row_upright, shrug, squat, straight_arm, tib_raise, wrist` — plus `other` (generic figure).
- Style: a simple stick-and-capsule figure on the same 120 × 90 canvas and the same CSS classes as the equipment drawings. Show the **end position** solid and the **start position** as a faint ghost, with one small arrow for the direction of effort. The working muscles (primary) are tinted with the day colour.
- `MovementPictogram` component; shown on the info sheet and the logger as a second tile labelled "How it moves", beside the machine tile. Custom exercises use their chosen pattern (the custom form gets a pattern picker with these pictograms).
- `scripts/contact-sheet.tsx` gets a `movement` mode to render all 44 for review; review it in light and dark and fix any that are unclear.
- Catalogue test: every pattern in the seed has a pictogram; no unused pictograms except `other`.

### Acceptance checks
- Every seed exercise shows both a machine drawing and a movement pictogram on its info sheet.
- The contact sheet shows 44 distinct, recognisable figures in both themes.

---

## M10 — Polish, performance and release

**Goal.** Make it feel finished, fast and safe, then help the user put it online.

### Build and check
- Full walkthrough covering every milestone's flow; screenshots of every screen in both themes; fix inconsistencies (spacing, headings, button wording, empty states, long names, 360 px width).
- Performance with the 750-session fixture: Home, picker, logger, every Progress tab, report and recap — each under the targets in section 3.2. Fix with memoisation, indexed queries and stored stats, not by dropping features.
- Accessibility pass: keyboard focus order, labels, contrast in both themes (check text on day colours), reduced motion respected for sheet animations.
- Offline: with the network off, every screen works except the How-to link (which says it needs a connection).
- Lighthouse PWA and best-practices check (if available locally); fix installability issues.
- Update `README.md`, `docs/CLAUDE-CODE-GUIDE.md` (deployment section), `docs/PROGRESS.md` and `CLAUDE.md`.
- Prepare deployment: confirm `npm run build` output works under a sub-path (`BASE_PATH=/gym-app/ npm run build` then preview), and write a short `docs/DEPLOY.md` for Netlify / Cloudflare Pages / GitHub Pages, including the warning that data belongs to one web address and moves only via backup.

---

## 6. Cross-cutting details that every milestone must respect

### 6.1 Data and time
- Every function that needs "now" or "today" takes it as an argument. UI passes `new Date()` / `isoDateLocal(new Date())`.
- Week = Monday 00:00 to Sunday 23:59 local time. Month = calendar month local time.
- A session's date is its start date (`Entry.date` copies it).
- Body weight for any calculation on a date = `bodyweightOn(date, bodyLogs)` (M2).
- Never store derived numbers anywhere except `entryStats` and `suggestions`, both rebuildable.

### 6.2 Exercise definitions
- Calculations always read the exercise's **current** definition (muscles, rep range with `repRangeOverride`), as spec 1.3 says.
- Seed updates (`seedVersion` bump) keep `hidden` and `repRangeOverride`; custom exercises are never touched. If you add fields to seed exercises, bump `seedVersion`, update both seed copies, and extend the catalogue test.

### 6.3 Copy and tone
- Talk to the user as "you". Short sentences. Name the exercise and the numbers.
- Good: "Bench press: 3 × 10 at 60 kg last time. Go to 62.5 kg." Bad: "Great job! Consider increasing the load."
- Safety copy is calm and specific, ends with "If it lasts or limits movement, get it checked by a physio or doctor." Never diagnose.
- No emoji in the UI. Check marks and arrows as icons are fine.

### 6.4 Testing conventions
- Unit tests in `tests/`, named `<area>.test.ts`; fixtures in `tests/fixtures/`. Use the injected `createRepo(new GymDB('test-' + id))` pattern already used in `tests/data.test.ts`.
- Name tests by behaviour: `it('targets 62.5 kg after 3 × 10 at 60 kg on a 6–10 range')`.
- Snapshot tests only for message templates.

### 6.5 Things not to do
- Don't reintroduce `crypto.randomUUID`.
- Don't put hex colours in components or SVGs.
- Don't add a global CSS rule outside `@layer base`.
- Don't make network requests (except the How-to link the user taps, and nothing else). No analytics, no fonts from a CDN, no remote images.
- Don't store photos or anything else outside IndexedDB.
- Don't rename routes that already exist; add new ones.
- Don't change how swap, prefill-without-target or backup v1 import behave unless the milestone says so.

---

## 7. Definition of done for the whole project

- Every acceptance check in build-spec Parts 1–7 passes (with the reconciliations in section 4).
- Every rule in spec 5.5 is live with tests.
- The user can, on his phone, offline: start a Push day from the usual list, log a workout in a few taps, mark felt and pain on the body map, see the next target and why, see charts for each lift, see a weekly report and heat map, swap a busy machine, see every machine and movement drawn, take and compare progress photos, browse records and monthly recaps, and save a backup.
- Tests, typecheck, build and the walkthrough pass in light and dark.
