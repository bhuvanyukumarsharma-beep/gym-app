# Gym App — rules for Claude Code

A personal, phone-first gym progress tracker (Push / Pull / Legs, kg, one user, mostly unplanned logging). It is a PWA that stores everything on the phone in IndexedDB.

## Where things are written down
- `docs/prompts/MASTER-PROMPT.md` — **how to work and the detailed brief for every remaining milestone (M1.5–M10).** Read sections 0–5 every session. Where it reconciles the spec with the built code (section 4), it wins.
- `docs/PROGRESS.md` — milestone checklist, decisions log, known issues. Update it at the end of every session.
- `docs/prompts/START-HERE.md` — the user's guide to sessions; slash commands live in `.claude/commands/` (`/milestone`, `/change`, `/verify`, `/status`).
- `docs/build-spec.md` — screens, data model, build order, milestones M0–M8. Part 7 covers swap, equipment pictures, dark mode, how-to link, photos, PR wall and recap.
- `docs/logic.md` — formulas, thresholds and rules, sections 1–12 (e1RM, progression, felt and pain, weekly analysis, suggestions, body weight).
- `docs/exercises.seed.json` — the same data as `src/data/seed/exercises.json`. The one in `src/` is the one the app reads.
- If the two specs disagree, `logic.md` wins on numbers and `build-spec.md` wins on UI and data structure.

## Current status
- Done: M0 skeleton and M1 logging core (first pass): day discs, exercise picker, session, set logger (draft row + Log set), rest timer, history, summary with set edit, swap, 53 equipment drawings, dark mode, how-to link, form notes, backup export/import, basic lifts list. 53 tests.
- Done (M1.5a): Home day choice (last-done line, Suggested next, Same as last time, Other), stale workout dialog, Your usual (2 of last 4, median order) with Select/Clear usual, picker sort and collapsed groups, row "Last: …" line, search across all days, custom exercises (form, machine picker, validation, edit, delete), hide/unhide, Settings → Exercises.
- Done (M1.5b): reorder by drag or ⋯ menu, card status (not started / in progress / done), set type chip, RIR chips (Settings toggle), long-press keypad, machine note, left/right sets, Done · next exercise, set notes, wake lock, automatic warm-ups on Finish, body weight prompt, History PR badge and duration, editing finished workouts. 170 tests.
- Done (M2): `domain/calc.ts` (load types, volume, e1RM, counted sets, entry stats with PR flags, effective sets, trend, 7-day body weight), `EntryStat` stored per finished workout and rebuilt on import, on first open and from Settings → Rebuild statistics. Summary, History and the Progress list read the stored stats. 227 tests.
- Done (M3): `components/bodymap/` (`shapes.ts` 23 regions × 2 sides + 14 joints, `BodyMap` with display/felt/pain/heatmap/select modes, zoom, `BodyMapSheet`, `PainSheet`, `MuscleList`, `MuscleSelect`), felt asked after each exercise (skippable), pain marks with safety message, swap avoids painful joints, muscle page `/muscle/:id`, custom exercise form picks muscles on the body. `domain/felt.ts`, `pain.ts`, `bodymap.ts`, `muscle.ts`. 296 tests.
- Done (M4a): Progress has tabs in the URL (`/progress/exercises`, `/progress/feed`), the Exercises list (sparkline, trend, last top set, day filter), the exercise detail page `/progress/exercise/:id` (progress chart with range and Volume toggle, records, rep records, recent sessions, expected vs personal body map, pain history), and the changes Feed (`domain/feed.ts` `buildFeed`). `domain/chart.ts`, `components/charts/` (Recharts, lazy-loaded). 354 tests.
- Done (M4b): Progress now has five tabs (`/progress/exercises|muscles|balance|weight|feed`). Muscles = heat map with Volume / Felt / Pain and week selector (`domain/heat.ts`), Balance = workouts per week, sets per muscle, push vs pull (`domain/balance.ts`), Body weight = 7-day average chart, change vs last week, relative strength, measurements (`domain/bodytrend.ts`). Home has a **+ Weigh-in** card. The muscle page shows this week's sets. Dev-only sample data: Settings → Developer (`src/dev/`, never in a production build; run `npm run check:build` after `npm run build`; `scripts/sample-shots.mjs` times the tabs). 389 tests.
- Done (M5a): `domain/loads.ts` (`GymProfile`, `nextLoad`, `roundToAchievable`: the only place that knows which weights exist), `domain/rules/` (`computeTarget` for P1–P5, messages, types), Settings → My gym (`/settings/gym`, stored in `kv` key `gym`), stack step on the machine note, target card with Why? in the logger, set pre-fill from the target, "Next time" on the summary. The logger's weight + and − go through `nextLoad`. 436 tests.
- Done (M5b): `domain/rules/engine.ts` (types, `runRules`, `mergeSuggestions`, snooze and display selectors), `safety.ts` (S1–S3), `progress.ts` (G1, G2, F1, I1, P1–P5), `weekly.ts` (W1–W4, B1 registered, logic in M6), `registry.ts`. Findings are stored in the `suggestions` table (derived, never exported) by `repo.refreshSuggestions`, triggered by pain saved, finish, edit, delete and app open. UI: Home cards (max 3, dismiss, Why?), S1 `SafetyBanner`, amber dot on the Exercises list, suggestion cards in the logger, exercise page and summary, deload week toggle and "Start a deload week". 479 tests.
- Done (M6): `domain/profile.ts` (goal, rates, goal band), `domain/weekly.ts` (`buildWeeklyReport`, week list, day hints), W1–W4 and B1 in `domain/rules/weekly.ts` (run on the first open of each Monday), Settings → Me and my goal (`/settings/profile`), weekly report `/report/:weekStart`, Home in spec order (This week map, Last session, weigh-in, backup reminder), goal band and rate line on the Body weight tab, W3 findings on the Balance tab, day picker hint, dashed outline for recurring pain. 529 tests.
- Done (M7): Settings regrouped (rest timer length, Muscle targets `/settings/targets`, Count volume by what I feel, Export sets as CSV, storage quota); `domain/targets.ts` (`effectiveRegions`, used through `useRegions()` and the rule context), `domain/csv.ts`, `domain/pwa.ts`, `backupCounts` and `backupDue` in `domain/backup.ts`, `personalMuscleWeights` in `domain/felt.ts`; `state/saveBackup.ts` (share sheet on phones, else download), `state/pwa.ts` (update and install events), `components/PwaCards.tsx`, `ErrorBoundary`, `RestClock`, `RepRangeEditor` (in the exercise info sheet). 570 tests.
- Done (M8): Dexie version 2 (`progressPhotos`), photos (`AddPhotosSheet`, `PhotosTab`, `state/photoImage.ts` resize, `data/photoZip.ts` with `fflate`, Settings → Photos), PR wall (`domain/records.ts`, Progress → Records), monthly recap (`domain/recap.ts`, `RecapScreen`, Progress → Recaps, Home card), `domain/photos.ts`. Photos never appear outside the Photos tab and are never in the JSON backup or the recap. 612 tests.
- Done (M9): `components/movement/` (`figure.ts` geometry, `patterns.tsx` the 43 patterns + `other`, `pictograms.tsx` `MovementPictogram`, `PatternPicker`), a "How it moves" tile on the info sheet and in the logger, a movement picker on the custom exercise form (`iconKey` = `equipment.pattern`). Review all 44 with `npx tsx scripts/contact-sheet.tsx light movement`. 635 tests.
- Done (M10): speed with 750 workouts (`scripts/perf-big.mjs`; stats version 2 with `totalSets`; shared `useProgressInputs`; History and Feed show the newest part first), accessibility (`scripts/a11y.mjs`, `scripts/check-contrast.mjs`), offline (`scripts/offline.mjs`), Lighthouse, sub-path build, version 1.0.0 in Settings → About, `docs/DEPLOY.md`. 636 tests.
- Done (M11): optional AI Coach (Gemini), off by default. `domain/coach.ts` (`buildCoachPayload`, one-review-a-day rules, messages), `domain/coachSchema.ts` (payload and reply types, the validators and reply schema shared with the function), `domain/coachPrompt.ts`, `data/coachClient.ts` (the only Coach `fetch`), `state/coach.ts`, Settings → Coach, Home Coach card, `/coach`. Server: `netlify/functions/coach.mts` + `netlify/lib/` (passcode, 40 KB, validation, daily limit in Netlify Blobs failing closed, Interactions API with `store: false`). `netlify.toml`, `.env.example`, `npm run check:secrets`. Deploy with the Netlify CLI (`docs/DEPLOY.md`), details in `docs/COACH.md`. 720 tests.
- Calisthenics: brief in `docs/prompts/CALISTHENICS-MASTER-PROMPT.md`, spec and logic in `docs/calisthenics/` (code map: `docs/calisthenics/CODE-MAP.md`). Slash command `/cmilestone C<n>`.
- Done (C0): foundations, nothing visible. `SessionDay` gains `'cali'` (gym screens use `isDay`), calisthenics types, seed `src/data/seed/calisthenics.json` + `data/caliSeed.ts` (`ensureCaliSeed`), `npm run check:cali-seed` (`data/caliSeedCheck.ts`), Dexie version 3 (`plans`), `repo.cali` (`data/caliRepo.ts`), backup and CSV fields, volume weights (`domain/cali/volume.ts` → `EntryStat.volumeSets`), `domain/cali/constants.ts`, 7 apparatus entries with borrowed drawings, fixtures in `tests/fixtures/cali/`, gym regression test `tests/cali/gymRegression.test.ts`, gym screenshots in `tests/baseline/gym/` (not in git). 765 tests.
- Done (C1a): Settings → Training mode, gym Home card or "Try calisthenics" link, Gym · Calisthenics switch, calisthenics Home (`components/cali/CaliHome.tsx`), My equipment `/settings/kit`, Calisthenics settings `/settings/calisthenics`, glossary `/help/glossary`, calisthenics picker `/cali/start/:focus`, calisthenics info sheet section, custom calisthenics exercises (`domain/cali/custom.ts`), `full`/`skill` colours. Domain: `cali/mode.ts`, `kit.ts`, `picker.ts`, `format.ts`, `glossary.ts`. 806 tests.
- Done (C1b): calisthenics logger (`screens/CaliLoggerScreen.tsx` via `LogRoute`), hold timer (`domain/cali/holdTimer.ts`, `HoldTimerSheet`, `state/beeps.ts`), Too easy / Too hard (`domain/cali/stepSwitch.ts`), calisthenics swap (`domain/cali/swap.ts`), calisthenics workout screen, summary and History chips. 827 tests.
- Done (C2a): ladders engine (`domain/cali/ladders.ts`, `ladderEdits.ts`), prescriptions R0–R7 (`domain/cali/prescribe.ts`, added load through `computeTarget`), snapshots and "Finish with" entries (`domain/cali/sessionRx.ts`, `repo.cali.refreshSessionRx`), records in `EntryStat.cali` (`domain/cali/records.ts`, STATS_VERSION 3), target card and step badge in the logger and on workout cards, Ladders / records / Next on the summary. 885 tests.
- Done (C2b): `domain/cali/ladderView.ts` (level line, node states, strip, tree sections, picker ladder rows, prerequisites, your ladder edits), ladder page `/cali/ladder/:id` (`screens/LadderScreen.tsx`, `charts/LadderChart.tsx`), skill tree `/cali/skills` (`screens/SkillTreeScreen.tsx`), Home `LaddersStrip`, picker Ladders scope (`LadderScopeList`) and step lines, info sheet ladder section, "Put it on a ladder" (`LadderPlacePicker`, `repo.cali.putOnLadder`). 915 tests.
- Done (C3a): level tests (`domain/cali/tests.ts`: levels, placement on every ladder that never moves down, strength profile, training level, retest), placement in `workingStep` rule 4, `repo.cali` test functions (kv `cali.testRun`), `/cali/test` intro, `/cali/test/run/:sessionId` flow (`components/cali/test/`), `/cali/test/:sessionId` results (`StrengthRadar`, Move up). 967 tests.
- Done (C3b): Progress → Tests tab (`components/progress/TestsTab.tsx`, `testTrends`, `repo.cali.testProgress`; shown by `showTestsTab`, never in Gym mode), Home level test and retest card (`components/cali/TestCard.tsx`, `testHomeCard`, `repo.cali.testCard`), Retest reminder setting. 979 tests.
- Done (C4a): plans. `domain/cali/plan.ts` (template choice, rotation, blocks and deload, slot filling, time trimming), `planSession.ts`, `pairs.ts`; `repo.cali.planView` / `createPlan` / `startPlanSession`; `/cali/plan/new` (`PlanWizardScreen`), `/cali/plan` (`PlanScreen`), Home `NextUpCard`, A1/A2 pair cards and "Next: A2" in the logger, Update my plan on test results. New optional fields `Plan.level`, `Entry.slot`. 1053 tests.
- Done (C4b): welcome flow `/welcome` (`screens/WelcomeScreen.tsx`, `domain/cali/onboarding.ts`, steps shared with the wizard in `components/cali/wizard/`), safety note once (`SafetyNoteSheet`), plan editor `/cali/plan/:id/edit` (`domain/cali/planEdit.ts`, `components/cali/plan/`, `repo.cali.editPlan`), plans list `/cali/plans`, Choose a plan myself, Change goal (`GoalSheet`), skill practice under its own key `SKILL_PRACTICE_KEY`. An empty profile opens `/welcome`, so scripts press Skip first. 1095 tests.
- Next: calisthenics C5 (session formats, warm-up and cool-down, greasing the groove). Also still open: the phone-only checks in `docs/PROGRESS.md` Known issues, and the first real Coach review on the phone (the user tests the real key).
- Update this section and `docs/PROGRESS.md` at the end of every milestone.

## Rules
- Stack: React 19 + TypeScript + Vite + Tailwind CSS v4 + React Router + Dexie + Zustand + vite-plugin-pwa. Recharts is installed (M4); charts live in `src/components/charts/` and screens never import it directly. The body map shapes came from react-body-highlighter (MIT, licence in public/licenses/); it is not a dependency. Ask before adding any other library. `fflate` (photo zip) was approved in M8. `@netlify/blobs` (the Coach's daily counter, used by the server function only, never in the app bundle) was approved in M11.
- Layers: `screens/` → `data/hooks.ts` and `state/` → `data/repo.ts` → Dexie. Any layer may import the pure `domain/`; `domain/` imports only `types/`.
  - `src/domain/` is pure TypeScript: no React, no Dexie, no `Date.now()` (pass the time in). Every function there has unit tests in `tests/`.
  - `src/data/repo.ts` is the only place that talks to Dexie (with `caliRepo.ts`, which it builds as `repo.cali`, and the seed loaders). Screens use `src/data/hooks.ts`.
- Every threshold lives in `src/domain/constants.ts`.
- All weights are kg numbers. Format numbers only in components or `domain/format.ts`.
- Mobile first: design for 390 × 844, tap targets at least 48 px, main controls in the lower half of the screen.
- Never delete user data without a confirmation dialog. Schema changes use a new Dexie version with an upgrade function; never edit version 1.
- `crypto.randomUUID` is not available over plain http on a phone. Use `newId()` from `src/domain/time.ts`.
- Only ticked sets are stored. A workout with no sets is discarded on Finish.

## Calisthenics: rules that never bend (brief 3.2, short form)
1. The gym side does not change unless a milestone says so; `tests/cali/gymRegression.test.ts` and the baseline screenshots enforce it.
2. Calisthenics workouts are `day: 'cali'` (+ `caliFocus`). Handle `'cali'` deliberately wherever days are read or mapped. No separate mode field.
3. Seed data (ladders, tests, goals, templates, warm-ups, kit) is read-only, from `data/caliSeed.ts` at runtime. Only your choices go in IndexedDB (`plans`, `kv` `cali.*`).
4. Dexie version 3 (`plans`) was the one new version. Any other table or index: ask first.
5. Backup stays `backupVersion: 1` and keeps importing older files.
6. Prescription and ladder logic is pure (`src/domain/cali/`), takes `today`/`now`, and is tested with LOGIC 14's worked examples.
7. Added load reuses `computeTarget` / `nextLoad`. No second load ladder.
8. Shared analytics stay shared (heat map, weekly sets, pain, records), extended through LOGIC 7.1 and 8.
9. The Coach stays owner-only; no calisthenics milestone adds a network request.
10. Safety copy is used exactly as LOGIC 12.1 and SPEC 20.2 give it.
11. No exercise outside the seed is added in code; propose missing ones in the report.
12. Copy says "you", never the owner's name; a fresh install shows no owner data and production never seeds sample data.

## The Coach (M11): rules that never bend
- **The Gemini key is never in the client.** Not in the repo, the bundle, `dist/`, `localStorage`, IndexedDB, backups or logs. Only the Netlify function reads it, from `process.env.GEMINI_API_KEY`. `npm run check:secrets` must pass on the repo and `dist/`. Tests never call Gemini and never need a key.
- **Text only.** No photos, image data or photo metadata ever leave the phone. The payload never holds names, emails, device details, free-text notes or times of day (dates only).
- **Advice only.** The Coach never edits data, is never fed back into rules, targets or stats, never diagnoses, and never replaces the S1 pain safety message, which always shows first.
- **Off by default.** Nothing is sent until the user turns it on and asks; turning it off stops requests at once. The app's only network destinations are the How-to link and the app's own `/.netlify/functions/coach`. All Coach `fetch` calls live in `src/data/coachClient.ts`.
- The payload and reply validators live in `src/domain/coachSchema.ts` and are shared by the app and the function; change both sides together. The passcode (`kv` `coach.passcode`) is never exported in a backup.

## Equipment pictures (read before adding or changing exercises)
- Every exercise has `apparatus: string[]` — the first item is the main machine or station, the rest are extras (barbell, dumbbells, bench).
- Each apparatus id needs three things: an entry in `src/data/apparatus.ts`, a drawing in `src/components/equipment/drawings.tsx`, and use by at least one exercise. `tests/catalogue.test.ts` fails if any is missing.
- Drawings are schematic SVG on a 120 × 90 canvas and use the classes `.f .t .pad .wt .bnd .gnd` from `src/index.css`. Never put hex colours inside a drawing.
- Show equipment with `<ExerciseThumb>` or `<EquipmentGraphic>`. Run `npx tsx scripts/contact-sheet.tsx light` to see every drawing on one page (add `movement` for the movement pictograms in `src/components/movement/`).

## Styling rules (learned the hard way)
- Colours come from the CSS variables and Tailwind names in `src/index.css`. Dark mode is `data-theme="dark"` on `<html>`. Never hard-code colours in components.
- Any global element style (`button`, `body`, `a`) must sit inside `@layer base`. An unlayered global rule beats Tailwind v4 utilities and silently breaks text colours and spacing. Custom utilities use `@utility`.
- Day colours come from `[data-day="push|pull|legs|core"]` scopes (`--day`, `--on-day`). Put `data-day` on a wrapper; do not pass colours as props.
- Test every visual change in both light and dark.

## Doing a task
Milestones follow MASTER-PROMPT.md section 3. Small changes follow `.claude/commands/change.md`. In both:
1. Reply with a short plan and the files you will create or change. Wait for the OK.
2. Write tests first for any domain logic.
3. Implement.
4. Run `npm test`, `npm run typecheck` and `npm run build`. For anything visible, also run `npm run build && npm run preview -- --port 4173` and then `npm run e2e` (needs Chrome installed).
5. Finish by listing what changed, what passed and anything left undone. Update "Current status" above.
6. Do not commit until the user says so.
