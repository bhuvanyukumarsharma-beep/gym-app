# Calisthenics — master build prompt for Claude Code

> **How to use this file.** Keep it in the project at `docs/prompts/CALISTHENICS-MASTER-PROMPT.md`. Each session, tell Claude Code which calisthenics milestone to build — type `/cmilestone C1`, or use the kickoff messages in `docs/prompts/CALISTHENICS-START-HERE.md`. Claude Code reads this file, `CLAUDE.md`, `docs/PROGRESS.md`, `docs/calisthenics/SPEC.md`, `docs/calisthenics/LOGIC.md` and the seed, builds **one milestone**, and stops for your review.
>
> Everything below is written **to Claude Code**.

---

## 0. Who you're working for and what you're adding

You're extending **Gym App**, a phone-first progress tracker that Bhuvanyu built with you over milestones M0–M11. It logs gym workouts on a Push / Pull / Legs split in kilograms, shows progress per exercise, gives rule-based suggestions that always explain why, has a tappable body map for where he felt an exercise and where it hurt, drawings of every machine and movement, progress photos that never leave the phone, a PR wall, monthly recaps, and — for him only — a daily AI review from Gemini through a Netlify function protected by a passcode.

He wants to add **calisthenics** as a second training mode, and he wants **other people** to be able to use the app too. In his words: "I just don't want to wait for gym only… I want this app to show a specific calisthenics where people who want to do this can choose that option. It will make schedule for them, tell them exercises they can themselves choose and add different exercises… The way we have push-pull setup, similarly we'll have a separate option for calisthenics when we open the app."

What that means, decided in planning (details in `SPEC.md` and `LOGIC.md`):

1. **Same app, same database, a second mode.** On first run a new person chooses Gym, Calisthenics or Both. The owner's gym experience must not change at all unless he switches.
2. **Ladders are the core.** Calisthenics progress means harder versions of a movement, so every bodyweight movement sits on a ladder of steps with a clear standard for moving up.
3. **Plans are made for people** from their goal, days, minutes and equipment, run in four-week blocks with a deload and a retest — and people can build or edit their own.
4. **Level tests** place new people on the right steps.
5. **Everything about the body is shared**: body map, pain, weekly sets per muscle, heat map, body weight, photos, records, recaps, backups.
6. **For other people:** no accounts (data stays on each phone), a first-run flow, plain words with a glossary, safety copy, soft gates on advanced skills, and the Coach stays private to the owner.

Your job is to build it to the same standard as M0–M11: tested pure logic, a careful data layer, phone-first screens in both themes, and no lost data.

---

## 1. Read these first, every session

| File | What it gives you | Authority |
| --- | --- | --- |
| `CLAUDE.md` | House rules, styling lessons, current status | Always applies |
| `docs/PROGRESS.md` | Milestones done (M0–M11, then C0…), decisions, known issues | Update at the end of every session |
| `docs/calisthenics/CODE-MAP.md` | **Written by you in C0.** The real names in the current code that this brief refers to | Wins over any name guessed in this brief |
| `docs/prompts/CALISTHENICS-MASTER-PROMPT.md` (this file) | How to work and the brief for each calisthenics milestone | Wins on process and scope |
| `docs/calisthenics/SPEC.md` | Screens, behaviour, data model, copy, acceptance checks CA-1…CA-35 | Wins on UI and data structure |
| `docs/calisthenics/LOGIC.md` | Ladders, prescriptions, tests, plans, rules C1–C12, safety, constants, worked examples | Wins on numbers and rules |
| `docs/calisthenics/calisthenics.seed.json` | 126 new exercises, 30 overlays, 19 ladders, 9 tests, 11 goals, 11 templates, warm-ups, kit, glossary | The data. Copy to `src/data/seed/calisthenics.json` in C0 |
| `docs/prompts/MASTER-PROMPT.md` | The original brief. Sections 2.5 (visual identity), 3 (how to work), 6 (cross-cutting rules) still apply | Applies unless this file overrides |
| `docs/logic.md`, `docs/build-spec.md` | Gym logic and spec, including pain, body map, rules engine, stats | Shared behaviour |

Read the sections of SPEC and LOGIC that the milestone lists under **Read**. Don't skim them.

---

## 2. Where we start, and what this brief doesn't know

This brief was written from the planning conversation and the M0–M1 code. Milestones M1.5a to M11 were built later in sessions this brief's author didn't see. So:

- **Names in this brief are best guesses** for anything built after M1 (for example `computeTarget`, `effectiveSetsByMuscle`, `buildFeed`, `runRules`, `EntryStat`, `bodyweightOn`, the Coach payload builder). The original `MASTER-PROMPT.md` asked for those names, so they probably exist, but check.
- **C0 starts with a survey.** You'll read the code and write `docs/calisthenics/CODE-MAP.md` mapping every concept this brief relies on to the real file, function, type and table. Every later milestone uses that map. If something this brief assumes doesn't exist or works differently, say so in the C0 plan and propose the smallest adjustment.
- **Known facts from M0–M1** (verify they still hold): sessions are indexed by `day`; `SessionDay = Day | 'other'`; `Exercise` has `day`, `pattern`, `apparatus`, `loadType` (`total | per_hand | bodyweight | assisted | band`), `bwFactor`, `measure` (`reps | time_s | distance_m`), `unilateral`, `jointStress`, `iconKey`; `SetRow` has `type`, `typeSource`, `weightKg`, `reps`, `seconds`, `metres`, `side`, `rir`, `note`; `newId()` for ids; `isoDateTimeLocal` for dates; seed versioning via `ensureSeed` keeping `hidden` and `repRangeOverride`; the backup format `{ app, backupVersion: 1, exportedAt, customExercises, seedOverrides, tables: {...} }`; `data-day` sets `--day` / `--on-day`; drawings on a 120 × 90 viewBox with CSS classes.
- **Dexie versions:** M8 added at least `version(2)` for `progressPhotos`. Find the highest version now; calisthenics adds exactly one more (for `plans`).

---

## 3. How to work (every calisthenics milestone)

### 3.1 The loop

1. **Orient.** Read section 1 files. Run `npm test`, `npm run typecheck`, `npm run build`. If anything is red before you change code, stop and report it.
2. **Plan, then stop.** Reply with:
   - the milestone, and the SPEC / LOGIC sections you read;
   - files you'll create or change, one line each on why;
   - new types, tables, kv keys, constants (names and values);
   - decisions where the brief is silent, with your choice;
   - the tests you'll write, including which worked examples and acceptance checks they cover;
   - anything in this brief that looks wrong, risky or out of date with the code.
   
   **Wait for the user's OK.**
3. **Tests first for domain logic** (`tests/cali/*.test.ts`), then implement.
4. **Data layer** with repo tests on a fresh database per test.
5. **UI.** Keep files focused; split a screen past about 250 lines.
6. **Verify** (3.4), including the gym regression check (3.3).
7. **Report and record** (3.5). Stop. Don't start the next milestone in the same session.

### 3.2 Non-negotiable rules

Everything in the original MASTER-PROMPT 3.2 and 6.5 still applies (never lose data, pure `domain/`, constants named, kg only, no new libraries without asking, mobile first, both themes, accessibility, performance, don't stub, keep tests passing, `newId()`, no hex in components, global styles in `@layer base`, no network). In addition:

1. **The gym side must not change** unless a milestone says so. With `trainingMode: 'gym'`, Home, picker, logger, session, summary, history, progress and settings look and behave exactly as before (apart from the small "Try calisthenics" link and the What's new card, C1). The gym regression check (3.3) enforces this.
2. **Calisthenics sessions are `day: 'cali'`.** Every place that reads sessions by day, or maps every `SessionDay`, must handle `'cali'` deliberately. Don't add a separate `mode` field.
3. **Seed data is read-only.** Ladders, tests, goals, templates, warm-ups and kit come from the seed module at runtime. Only user choices go in IndexedDB (`plans`, `kv`).
4. **One new Dexie version, once** (C0), for `plans`. Any other index or table: ask first.
5. **Backup stays `backupVersion: 1`** and keeps importing older files. New data travels in `tables.plans` and `tables.kv`.
6. **Prescription and ladder logic is pure** (`src/domain/cali/`), takes `today`/`now` as arguments, and is covered by the worked examples in LOGIC 14.
7. **Added-load progression reuses the gym target logic** (`computeTarget` / `nextLoad`, LOGIC 5.5). Don't write a second load ladder.
8. **Shared analytics stay shared.** Don't fork the heat map, weekly sets, pain or records code for calisthenics; extend it with the overrides in LOGIC 7.1 and 8.
9. **The Coach stays owner-only** and no calisthenics milestone adds any network request.
10. **Safety copy is exact.** Use LOGIC 12.1 and the copy in SPEC 20.2; never weaken it.
11. **No exercise outside the seed** is added to the library in code. If you think one is missing, propose it in the report.
12. **For other people:** never assume the user is Bhuvanyu in calisthenics copy ("you", not "Bhuvanyu"), never show the owner's data or settings to a fresh install (there is none — but don't seed sample data in production).

### 3.3 Gym regression check

Before C0 changes anything, capture the gym baseline:

- Run the existing walkthrough in both themes and keep the screenshots of Home, picker, logger, session, summary, history and each Progress tab as `tests/baseline/gym/*.png` (or in the temp folder if the repo shouldn't hold images; say which).
- Add a test `tests/cali/gymRegression.test.ts` that builds a gym-only fixture history and asserts the outputs of the gym domain functions (usual exercises, suggested next day, weekly report, heat levels, PR flags, feed, prefill, swap) are **identical** before and after adding calisthenics data to the same database (calisthenics sessions present). Store the expected values in the test file.
- After each milestone, compare new gym screenshots with the baseline by eye; list any difference in the report and explain it. Expected differences: the "Try calisthenics" link (C1), filter chips that appear only when calisthenics data exists (C6).

### 3.4 Verification (all must pass before you report)

```bash
npm test
npm run typecheck
npm run build
npm run preview -- --port 4173     # second terminal or background
npm run e2e                        # ends in dark
SCHEME=light npm run e2e
npm run check:secrets              # from M11
npm run check:cali-seed            # added in C0
```

- Extend `scripts/walkthrough.mjs` with every new calisthenics flow (add steps, never delete). Run the calisthenics steps on a **fresh profile** (no data, to exercise onboarding) and on a **profile with gym data** (to exercise the owner path). Say how you set up each.
- Look at the new screenshots in both themes at 390 × 844 and 360 × 740. Check truncation of long step names ("One-Arm Pull-Up Negative", "Bodyweight Bulgarian Split Squat").

### 3.5 Report and record

1. `docs/PROGRESS.md`: tick the C-milestone items, add decisions (date, decision, reason), known issues.
2. `CLAUDE.md` Current status.
3. Reply:

```
## C# — <name>: done | partly done
What you can try on the phone: <3–6 plain bullets>
Gym side unchanged: <yes, or list the differences and why>
Changed files: <grouped>
Tests: <before → after>, typecheck, build, e2e light/dark, check:cali-seed: <pass/fail>
Decisions I made: <bullets>
Not done / known issues: <bullets or "none">
Suggested commit message: "<type>: <summary>"
Next milestone: <C# — name>
```

4. Don't commit unless asked.

### 3.6 Ask or decide

- **Decide** (and log): layout details, labels within the copy rules, default values the brief doesn't give, chart details, internal function names, how to split files.
- **Ask** (in the plan, recommendation first): anything that changes stored data shapes beyond SPEC 18, a new library, a new Dexie version beyond `plans`, changing a gym behaviour, changing a seed ladder, removing or renaming an existing route, any network use.

---

## 4. Architecture for calisthenics

### 4.1 Folders

```
src/
  data/
    seed/calisthenics.json          # copy of docs/calisthenics/calisthenics.seed.json
    caliSeed.ts                     # typed accessors: CALI_SEED, LADDERS, LADDER_BY_ID, TESTS, GOALS, TEMPLATES, KIT, GLOSSARY,
                                    # ladderOfExercise(id), stepIndex(ladder, exerciseId), ensureCaliSeed(db)
    repo.ts                         # extended (or repo/cali.ts if repo.ts is split already): plans, kit, overrides, GTG, tests
    hooks.ts                        # + useTrainingMode, useKit, usePlan, useLadderStatuses, usePrescription, useCaliHome…
  domain/
    cali/
      constants.ts                  # every CALI_* constant (LOGIC 13), re-exported from domain/constants.ts
      kit.ts                        # isAvailable, availableSteps, missingKitLabel
      ladders.ts                    # workingStep, graduated, sessionScore, progressWithinStep, levelScore, ladderStatus, ladderStatuses
      prescribe.ts                  # prescribe (LOGIC 5), afterTop, bandNext, doubleProgression
      tests.ts                      # levelFor, placeOnLadder, strengthProfile, trainingLevel, retestDue
      plan.ts                       # generatePlan, resolveSlot, resolveSession, estimateMinutes, trimToMinutes, nextUp, blockWeek
      warmup.ts                     # buildWarmup, rampSet
      formats.ts                    # intervalSchedule, amrapToSets
      gtg.ts                        # gtgSetSize, gtgToday, gtgWarnings
      swap.ts                       # suggestCaliSwaps (or a branch in domain/swap.ts; say which)
      records.ts                    # caliRecords (step unlocked, rep/hold/load bests, test bests)
      feed.ts                       # calisthenics feed events, merged into buildFeed
      volume.ts                     # set weights for GTG/conditioning/mobility (LOGIC 7.1), used by effectiveSetsByMuscle
      safety.ts                     # prerequisitesMet, friendlierExercise, advancedVisible
    rules/
      C1.ts … C12.ts                # calisthenics rules, registered in engine.ts
  screens/
    cali/
      CaliHomeScreen.tsx  WelcomeScreen.tsx  SkillTreeScreen.tsx  LadderScreen.tsx
      TestScreen.tsx  TestResultsScreen.tsx  PlanScreen.tsx  PlanWizardScreen.tsx  PlanEditorScreen.tsx  PlansScreen.tsx
      GtgScreen.tsx  IntervalTimerScreen.tsx  KitSettingsScreen.tsx  CaliSettingsScreen.tsx  GlossaryScreen.tsx
  components/
    cali/
      ModeSwitch.tsx  NextUpCard.tsx  FocusDiscs.tsx  LadderChip.tsx  StepBadge.tsx  TargetCard.tsx (or extend the gym one)
      HoldTimerSheet.tsx  WarmupCard.tsx  PairCard.tsx  TooEasyHardSheet.tsx  LadderLane.tsx  StrengthRadar.tsx
      KitChecklist.tsx  BandList.tsx  GtgCard.tsx  SafetyNoteSheet.tsx  HelpTip.tsx
tests/
  cali/                             # all calisthenics tests
  fixtures/cali/                    # builders and fixture histories
```

If the current code already splits `repo.ts` or `hooks.ts` by area, follow that pattern instead and note it in CODE-MAP.

### 4.2 Key signatures (pure, `src/domain/cali/`)

```ts
// kit.ts
isAvailable(ex: Exercise, kit: KitState): boolean
missingKit(ex: Exercise, kit: KitState): KitItemId[][]           // the unmet groups, for "Needs rings"

// ladders.ts
type CaliHistory = {                                              // built by the repo, read-only
  sessions: Session[];                                            // day === 'cali' and gym sessions where needed
  entriesByExercise: Map<string, EntryWithSets[]>;                // ordered by date, then session start
  tests: TestResult[];                                            // latest first
  stepOverrides: Record<string, { exerciseId: string; setAt: IsoDateTime }>;
};
sessionScore(step: LadderStep, entry: EntryWithSets): number
qualifies(step: LadderStep, entry: EntryWithSets, exercise: Exercise): boolean
graduated(ladder: Ladder, stepIdx: number, h: CaliHistory): { done: boolean; on?: IsoDate }
workingStep(ladder: Ladder, h: CaliHistory, kit: KitState, today: IsoDate): number | null
ladderStatus(ladder: Ladder, h: CaliHistory, kit: KitState, today: IsoDate): LadderStatus
  // { ladderId, workingIdx, workingExerciseId, progress, levelScore, graduated: (IsoDate|null)[],
  //   available: boolean[], lockedReasons: (string|null)[], readyToMoveUp: boolean, stalled: boolean, belowRange: boolean }
ladderStatuses(ladders: Ladder[], h, kit, today): Map<string, LadderStatus>

// prescribe.ts
prescribe(input: PrescribeInput): Prescription                     // LOGIC 5, returns ruleId + why
// PrescribeInput = { ladder?: Ladder; stepIdx?: number; exercise: Exercise; history: CaliHistory; slot?: ResolvedSlot;
//                    level: TrainingLevel; rangeBias: 'low'|'mid'|'high'; deload: boolean; pain: PainMark[];
//                    kit: KitState; gym?: GymProfile; bodyweightKg: number | null; today: IsoDate }

// tests.ts
levelFor(test: LevelTest, value: number | string): 1|2|3|4|5
placeOnLadder(ladder: Ladder, results: Map<string, TestResult>, kit: KitState): number
strengthProfile(results, statuses): Record<CaliArea, { level: number; source: 'test' | 'training' | null }>
trainingLevel(profile): TrainingLevel

// plan.ts
generatePlan(input: { goal: Goal; days: number; minutes: number; preferredDays: number[]; level: TrainingLevel;
                      kit: KitState; statuses: Map<string, LadderStatus>; mode: TrainingMode; templateId?: string; today: IsoDate }): Plan
resolveSession(plan: Plan, sessionKey: string, ctx: ResolveCtx): ResolvedSession   // slots → exercises, sets, prescriptions
estimateMinutes(resolved: ResolvedSession): number
trimToMinutes(resolved: ResolvedSession, minutes: number): ResolvedSession
nextUp(plan: Plan, sessions: Session[]): string                    // session key
blockWeek(plan: Plan, today: IsoDate): 1 | 2 | 3 | 4

// warmup.ts, formats.ts, gtg.ts, swap.ts, records.ts, feed.ts, volume.ts, safety.ts — as LOGIC 10.8, 10.10, 10.9, 3.6, 8, SPEC 16.3, 7.1, 4.8/11
```

Adjust names to match the code's existing style (CODE-MAP), keep the behaviour.

### 4.3 Main flows

**Start a plan session**
```
NextUpCard.Start → repo.startPlanSession(planId, sessionKey, now)
  → read plan, kit, history index, pain, settings, gym profile, body weight
  → domain: statuses = ladderStatuses(...); resolved = trimToMinutes(resolveSession(...), plan.minutes)
  → write session {day:'cali', caliFocus, format, planId, planSessionKey, blockNumber, blockWeek}
  → write entries in slot order {slotKey, group, ladderId, prescription snapshot}
  → navigate /session/:id
```

**Log a set**
```
Logger → repo.logSet(entryId, draft)                 // existing, with formBroke/band/gtg
  → live prescription recomputed by usePrescription(entryId) for the next set's draft and the target card
```

**Finish**
```
SessionScreen.Finish → repo.finishSession(id)       // existing: auto warm-up rule, stats, rules
  → + calisthenics: freeze prescription snapshots, run C1/C3/C4/C5/C10, feed events, records
  → Summary shows ladder progress and next prescriptions
```

---

## 5. Decisions already made (don't reopen without a reason)

| Topic | Decision | Why |
| --- | --- | --- |
| Separate app or same app | Same app, same database, a second mode | Keeps body map, pain, photos, backup, Coach; the owner trains both |
| Marking calisthenics sessions | `Session.day = 'cali'` + `caliFocus` | `day` is indexed; TypeScript finds every place to update |
| Exercise identity | One `exercises` table; `discipline` field; existing bodyweight exercises keep their ids as `both` | Shared history for push-ups, pull-ups, dips |
| Ladders, tests, templates | Seed data, read at runtime | No migrations when the seed improves |
| Plans | New `plans` table; templates resolved at each session start | Plans follow the person up the ladders |
| Plan scheduling | Rotation queue ("Next up"), not calendar slots | Matches unplanned training; missed days don't pile up |
| Blocks | 4 weeks, week 4 deload + retest | Simple, widely used |
| Graduation | Sets × value clean, in 2 of the last 3 sessions | Robust to one good day |
| Added load | Reuse the gym target logic | One source of truth for loads |
| Volume | Shared; GTG 0, conditioning 0.5, mobility 0 | Honest weekly sets |
| Warm-ups | Ticked, not logged | No clutter in history or volume |
| Tests | Stored as sessions with `caliFocus: 'test'` | History, heat map and records for free |
| Advanced skills | Hidden behind prerequisites and a setting, with an override | Safety for strangers without blocking experienced people |
| Coach | Owner-only; calisthenics block added in C9 | Quota and privacy |
| Reminders | None (GTG explains why) | A closed web app can't schedule them reliably |
| Units, language | kg, English | Out of scope for now |

Open decisions to raise in the relevant plan (recommendation in brackets):
- C0: whether `CODE-MAP.md` lives in `docs/calisthenics/` [yes].
- C1: whether to show focus discs for Upper/Lower/Conditioning as well [no — six discs: Full, Push, Pull, Legs, Core, Skills].
- C2: whether the level score chart should start at the first logged step or at step 0 [first logged step, with the y-axis labelled by step names].
- C4: default session length for new people [45 minutes].
- C5: whether the interval timer's beeps should play when the phone is on silent [follow the browser; say so in settings].
- C8: whether pose pictograms are drawn by hand or composed from a small skeleton model [hand-drawn on the 120 × 90 canvas, using shared limb primitives].

---

## 6. Milestone order

| # | Name | Depends on | Size |
| --- | --- | --- | --- |
| C0 | Survey, foundations and data | M11 done | M |
| C1 | Mode switch, library, picker and logging | C0 | L — may split C1a (Home, mode, picker, kit) / C1b (logger, hold timer, too easy/hard, swap, session, summary, history) |
| C2 | Ladders, prescriptions and the skill tree | C1 | L |
| C3 | Level tests and placement | C2 | M |
| C4 | Plans and onboarding | C3 | L — may split C4a (generator, plan screens, starting sessions) / C4b (wizard, onboarding, editor) |
| C5 | Formats, timers, warm-ups and GTG | C4 | M |
| C6 | Progress, records, feed, weekly report and recap | C2 (C3 for tests tab) | M |
| C7 | Suggestion rules and safety | C2, C4 | M |
| C8 | Drawings, info sheets and glossary | C1 (can run any time after) | M |
| C9 | Coach for calisthenics and privacy for others | C7 | S |
| C10 | Polish, performance, docs and release | all | M |

One milestone per Claude Code session. If you propose a split, name the parts C1a/C1b and add both to PROGRESS.md.

---

## C0 — Survey, foundations and data

**Goal.** Know the real code, then lay every foundation calisthenics needs — types, seed, the one Dexie version, kit and settings storage, backup — with no visible change to the app.

**Read:** this file in full; SPEC 2, 18, 19; LOGIC 2, 3, 7.1, 13; the seed file; the original MASTER-PROMPT 3 and 6.

### Build

**1. Survey and code map.** Before planning, read: `src/types/index.ts`, `src/data/db.ts`, `src/data/repo.ts` (and any split files), `src/data/hooks.ts`, `src/data/seed.ts`, `src/domain/` (every file), `src/domain/rules/`, `src/App.tsx`, `src/screens/` (Home, Picker, Session, Logger, Summary, History, Progress, Settings), `src/components/bodymap/`, `src/components/movement/`, the Coach client and function, `scripts/walkthrough.mjs`, `docs/PROGRESS.md`. Then write `docs/calisthenics/CODE-MAP.md` (Appendix A template): for every concept in Appendix A, the real file, export name, type and a one-line note. Put the code map in the plan reply too (short form).

**2. Gym baseline** (3.3): screenshots and `tests/cali/gymRegression.test.ts` with expected gym outputs captured **before** any change.

**3. Types** (SPEC 18.1–18.2): add every calisthenics type; extend `Exercise`, `Session`, `Entry`, `SetRow`, `Settings`. Extend `SessionDay` with `'cali'`, then fix every compile error deliberately:
- Labels and colours for `'cali'` (label "Calisthenics"; colour from `caliFocus`, SPEC 19).
- Gym queries that list or rank sessions by day must skip `'cali'` (most do already because they filter by `push/pull/legs/other`; check each).
- Generic history, stats, heat map, feed, weekly report and backup must include `'cali'` sessions.
- List every place you changed in the report.

**4. Seed.** Copy `docs/calisthenics/calisthenics.seed.json` to `src/data/seed/calisthenics.json`. Create `src/data/caliSeed.ts` with typed exports (4.1) and lookup maps. Implement `ensureCaliSeed(db)` (SPEC 18.5): insert new exercises, apply overlays, keep `hidden` and `repRangeOverride`, store `caliSeedVersion` in `kv`, run after `ensureSeed`. Re-running is a no-op. If the gym seed version bumps later, overlays are re-applied.

**5. Seed check script.** `scripts/check-cali-seed.ts` (run with the project's existing TS runner, or compile through Vitest as a test) and `npm run check:cali-seed`, running the same checks used when the seed was made: every id resolves, muscles/joints/apparatus/patterns/kit ids valid, ladder steps and alts exist with `cali` metadata, standards inside ranges, placement and prerequisite references valid, test `stepLevels` cover their ladder, templates reference valid ladders/exercises, warm-ups valid, names unique across both seeds. Plus: every `iconKey` starting `cali.` is in a known pose list (for C8), and every apparatus id either exists in `apparatus.ts` or is in the C0 fallback map (SPEC 18.5).

**6. Apparatus fallback.** Add the 7 new apparatus entries (names, where, setup from the seed) to `apparatus.ts` with drawings mapped to the fallback drawings until C8.

**7. Dexie.** Add `this.version(N + 1)` with `plans: 'id, status, createdAt'`. Migration test: populate version N with gym data (sessions, entries, sets, felt, pain, body logs, stats, suggestions, photos, kv), upgrade, assert counts and samples.

**8. Repo foundations** (no UI yet):
- Kit: `getKit()`, `saveKit(kit)` with defaults (floor, wall).
- Settings: extend `DEFAULT_SETTINGS` with `trainingMode` (absent), `homeMode: 'gym'`, `cali` block (SPEC 18.4). `getSettings` merge already handles new fields.
- Plans: `listPlans()`, `getActivePlan()`, `savePlan(plan)`, `archivePlan(id)`, `deletePlan(id)` (only one active at a time, enforced in the repo).
- Overrides: `getStepOverrides()`, `setStepOverride(ladderId, exerciseId, now)`, `clearStepOverride`; `getPrereqOverrides()`, `setPrereqOverride`; `getLadderEdits()`, `saveLadderEdits`.
- `startCaliSession(focus, exerciseIds, now, extra?)` → session `day: 'cali'`, `caliFocus`, other fields from `extra`. Reuse `startSession` internals.
- `buildCaliHistory(today)` → the read-only `CaliHistory` index (4.2) in one pass, for the domain functions.
- Backup: include `plans`; import accepts files without it; tests (SPEC 18.6).
- CSV: append the new columns (SPEC 18.7), test with a calisthenics fixture.

**9. Volume overrides.** In the shared `effectiveSetsByMuscle` (or wherever weekly sets are counted), apply LOGIC 7.1 weights through a pure helper `setWeightForVolume(set, session, exercise)` in `domain/cali/volume.ts`. Add tests: GTG 0, conditioning-format 0.5, mobility 0, test sets 1, normal calisthenics sets 1, gym sets unchanged.

**10. Constants.** All `CALI_*` constants from LOGIC 13 in `domain/cali/constants.ts`, re-exported.

**11. Fixtures.** `tests/fixtures/cali/builders.ts` (Appendix C) and a small fixture history used by later milestones.

### Tests
- Seed: counts (126 new, 30 overlays, 19 ladders, 9 tests, 11 goals, 11 templates); overlays keep ids, `hidden`, `repRangeOverride`; second run no-op; custom exercises untouched.
- `check:cali-seed` passes; a deliberately broken copy of the seed (in the test) fails with a clear message.
- Migration test (7). Backup round trip with plans and calisthenics fields. CSV columns.
- Volume weights (9).
- Gym regression test passes with calisthenics sessions present in the database.
- Every `SessionDay` mapping handles `'cali'` (a test that iterates the union's values through the label/colour helpers).

### Walkthrough
No new steps (nothing visible). Run the existing walkthrough in both themes; screenshots must match the baseline.

### Acceptance
CA-1 (data side), CA-2 (domain side, via the regression test), CA-3, CA-4, CA-5.

**Out of scope:** any screen. Don't show the mode switch yet.

---

## C1 — Mode switch, library, picker and logging

**Goal.** A person can choose calisthenics, set their equipment, start a free calisthenics workout from a focus disc, log reps and holds with the hold timer, mark form, use bands and added weight, switch to an easier or harder version, swap, finish, and see it in History — while the gym side stays as it was.

**Read:** SPEC 2, 4 (without 4.2's plan content and 4.4 ladders strip, which come in C2/C4), 5, 6, 7, 8, 10, 11, 17.1–17.3, 19, 20; LOGIC 3, 6, 4.7 (Too easy/hard mechanics only), 3.6 (swap).

Propose a split into **C1a** (mode, Home, kit, picker, info sheet basics) and **C1b** (session, logger, hold timer, too easy/hard, swap, summary, history) if you think one session is too much.

### Build

**Mode and Home**
- `trainingMode` handling at app start (SPEC 3.1/3.4 minimal version): existing data + no `trainingMode` → set `'gym'` and queue the What's new card. Fresh install → for now (until C4 builds `/welcome`), Home opens in gym mode with a "Set up calisthenics" card that opens Settings → Training mode and the kit screen. Note this temporary path in PROGRESS.
- `ModeSwitch` (SPEC 2.1) when `both`; `homeMode` remembered.
- **Calisthenics Home** (SPEC 4) with: resume card, focus discs (4.3) with "Last" and Same as last time, suggestions (existing component, shared), This week heat map (existing), last session, weigh-in. The Next up / Make a plan card shows only the "Train freely with the discs below" text until C4. Ladders strip comes in C2 (leave the slot). GTG in C5.
- Gym Home: "Try calisthenics" link (SPEC 4.6) and the What's new card (SPEC 3.4) — the card's "Take a look" opens Settings → Training mode for now.
- New tokens `full` and `skill` (SPEC 19) in both themes; `DayDisc` supports the calisthenics focus labels.

**Settings**
- Training mode row (SPEC 17.1).
- **My equipment** `/settings/kit` (SPEC 17.2) with `KitChecklist` (drawings via the fallback map), bands list (add, rename, reorder by drag or up/down buttons, delete), added weights chips.
- **Calisthenics settings** `/settings/calisthenics` (SPEC 17.3) with the items that exist now: Show advanced skills, Hold timer options, Sounds, Vibration, Rest between pairs, Glossary link (the glossary screen itself can be a simple list now; C8 polishes it), Safety note.

**Picker** (SPEC 6)
- Calisthenics configuration of `PickerScreen`: scopes (This focus · Everything; the Ladders scope arrives in C2), kit toggle, groups by family ordered by difficulty (ladder order arrives in C2), rows with last-time line for reps or holds, Gym tag in search. Focus → families mapping: full = all; push = push_horizontal, push_vertical, dip, skill_planche, skill_handstand; pull = pull_vertical, pull_horizontal, muscle_up, skill_front_lever, skill_back_lever; legs = squat, hinge, hamstring, calf; core = core_*; skills = skill_*, core_compression.
- Your usual for calisthenics focus (SPEC 5).
- **Info sheet** calisthenics additions (SPEC 6.4) except the ladder section (C2): coaching, mistakes, difficulty words, needs, tempo, wrist note.
- **Custom exercise form** calisthenics fields (SPEC 6.5) except "Put it on a ladder" (C2).

**Session, logger and summary**
- Session screen for `day: 'cali'` (SPEC 7.1, 7.3 without step badges and targets, 7.4). Pairs come with plans (C4); straight sets now.
- Logger calisthenics layout (SPEC 8.2): reps or seconds stepper, side chips, **+ Add weight**, **Band** chips, **Form broke down**, warm-up toggle, RIR chips if on. The target card shows "last time" only until C2.
- **Hold timer** (SPEC 8.3, LOGIC 6.3) with Web Audio beeps (generate tones with an `OscillatorNode`; no audio files), vibration, count-in, count-up and count-down modes, wake lock.
- **Too easy / Too hard** (SPEC 8.5): until C2 has ladder status, use the seed ladder order for the next/previous step and kit availability; prerequisites ignored here (C7 adds them).
- **Swap** for calisthenics entries using `suggestCaliSwaps` (LOGIC 3.6) — a branch in the existing swap sheet when the session is calisthenics.
- Summary for calisthenics (SPEC 10) without ladder progress and next prescriptions (C2): tiles including total hold time; edit sheet supports form, band and added kg.
- History (SPEC 11): focus disc and label; filter chips when both kinds exist.
- `SetEditSheet` and `sets.csv` include the new set fields.

### Tests
- Mode logic: existing data → gym + What's new; fresh → card; switching mode changes Home only.
- `isAvailable` / `missingKit` for every needs shape in the seed (a table-driven test over all seed exercises with three kits).
- Picker filtering by focus and kit (domain helper `caliPickerGroups(exercises, focus, kit, query)`).
- Calisthenics usual (2 of last 4 by median position) with fixtures.
- `suggestCaliSwaps`: same family, ±1 difficulty widening to ±2, kit, pain joints, ordering, max 3 (CA-10).
- Too easy/hard helper: next/previous available step, replace vs insert (CA-9).
- Hold timer state machine as a pure reducer (`holdTimerReducer(state, event, now)`) with tests for count-in, count-up, count-down, stop, leave.
- Logging `formBroke`, `band`, added kg round-trips through repo, backup and CSV.
- Gym regression test still passes.

### Walkthrough
Owner profile (gym data): Home unchanged + "Try calisthenics" link; switch to Both; mode switch; set kit (pull-up bar, bands with two bands, parallettes); Pull disc → picker (kit filter on, Your usual empty) → add pull-ups, negative pull-ups, hollow hold → log 3 sets of negative pull-ups with one "Form broke down" → hollow hold with the hold timer (count-in, stop) → Too hard on pull-ups → swap on hollow hold → finish → summary → History filter chips. Fresh profile: "Set up calisthenics" card → kit → Calisthenics Home → Full disc. Screens in both themes.

### Acceptance
CA-1 (UI), CA-2, CA-6, CA-7, CA-8, CA-9, CA-10.

**Out of scope:** ladders UI, prescriptions, plans, tests, onboarding, formats, GTG, rules, new drawings.

---

## C2 — Ladders, prescriptions and the skill tree

**Goal.** Every calisthenics exercise knows where it sits; the app shows the person's step on each ladder, how close they are to moving up, and exactly what to do next session and why.

**Read:** SPEC 4.4, 6.2–6.4 (ladder parts), 7.3 (step badge, target line, mixed), 8.1, 10, 12; LOGIC 4, 5, 8 (new step record), 14.1–14.5.

### Build

**Domain**
- `ladders.ts`: `sessionScore`, `qualifies`, `graduated`, `workingStep`, `progressWithinStep`, `levelScore`, `ladderStatus`, `ladderStatuses` exactly per LOGIC 4, including alts, unilateral, band rules, form flag, GTG and test sets excluded from working-step and graduation, overrides, placement fallback (placement itself in C3: until then rule 4 of LOGIC 4.1 returns nothing).
- Ladder edits (custom exercises inserted into ladders, SPEC 6.5/18.4): `effectiveLadder(ladder, edits)` returns the ladder with inserted/hidden steps; every function uses effective ladders.
- `prescribe.ts`: the full LOGIC 5 decision table (R0–R7), double progression, holds, range bias, `afterTop`, band mode, added-load mode via the existing `computeTarget`/`nextLoad` (LOGIC 5.5), free-workout defaults, why lines. Deload input is accepted but nothing sets it until C4.
- `records.ts`: "new step" records and rep/hold/added-load bests (LOGIC 8). Wire them into the existing record/PR machinery so the summary badges and the PR wall read the same flags (the PR wall's calisthenics cards come in C6). If `EntryStat` needs fields (`bestHoldS`, `cleanWorkingSets`, `addedKgTop`, `stepGraduated`), add them, update `entryStat`, and make `rebuildAllStats` produce them; extend its equality test.

**Data**
- `useLadderStatuses()` (memoised per history change), `usePrescription(entryId)`.
- `repo.setStepOverride` wired to Set my step.
- Prescription snapshots on entries for calisthenics sessions: refreshed at session start and when the person opens the logger, frozen on finish (SPEC 18.3).
- Mixed prescriptions (R3): starting the session (or opening the logger, for free workouts) creates the linked "finish with" entry (`transitionOf`) right after the main entry.

**UI**
- Step badges and "Ready to move up" (SPEC 6.2, 7.3, 8.1). Picker **Ladders** scope (SPEC 6.3) and ladder order within families.
- **Target card** for calisthenics with Why? (SPEC 8.1): uses the gym target card component if it fits; otherwise a sibling with the same look.
- Draft pre-fill from the prescription (LOGIC 6.4).
- **Too easy / Too hard** now use `ladderStatus` (available steps, locked reasons).
- Info sheet ladder section (SPEC 6.4), custom form "Put it on a ladder".
- **Ladders strip** on calisthenics Home (SPEC 4.4).
- **Skill tree** `/cali/skills` (SPEC 12.1) with the list view; **Ladder detail** `/cali/ladder/:id` (SPEC 12.2) with chart (use the existing chart wrapper components over Recharts), steps list, prerequisites panel (read-only until C7), notes, Set my step, your edits.
- Summary: ladder progress and next-time lines (SPEC 10).
- Advanced ladders collapsed in the skill tree when the setting is off (full gating in C7).

### Tests
- Every worked example in LOGIC 14.1–14.5 (CA-11), plus:
- Graduation window: 2 of last 3; a bad session between two good ones still graduates; graduation date is the second qualifying session.
- Unilateral (CA-12), band never graduates the full step (CA-13), form-broke sets excluded, GTG/test sets excluded, alts counted.
- Working step: override newer than last log wins; older override loses; 28-day window; hardest logged step.
- `prescribe`: one test per decision-table row R0–R7, each `afterTop` value, band progression up and down, added-load hand-off to `computeTarget` (property test: every added-load target is achievable with the gym profile or 2.5 kg steps), range bias low/high, free-workout defaults.
- Records: first entry gets none; new step once ever; rep/hold/load bests.
- Ladder edits: inserted step appears in order and graduates like any step; hidden step skipped.
- Performance: `ladderStatuses` for 19 ladders on the 750+250 fixture under 50 ms in Node.

### Walkthrough
Owner profile with a fixture history (load through the dev-only sample data or the walkthrough's setup): Calisthenics Home ladders strip → ladder detail (chart, steps, Set my step) → skill tree (lanes and list view) → start a free Push session with the push-up ladder at "ready to move up" → target card says move up → Why? → log → summary shows "New step". Mixed transition session. Both themes.

### Acceptance
CA-11, CA-12, CA-13, CA-14, CA-15.

**Out of scope:** placement from tests (C3), plans and deloads (C4), rule findings on Home (C7; the target card already explains).

---

## C3 — Level tests and placement

**Goal.** A short, clear test that places a person on the right steps and gives a strength profile they can retake every block.

**Read:** SPEC 13, 16.1 (Tests tab); LOGIC 9, 14.7.

### Build
- `tests.ts`: `levelFor`, `placeOnLadder` (all placement rule shapes, kit fallback to the nearest easier available step), `strengthProfile` (with "from training" fallback via stage levels), `trainingLevel`, `retestDue(lastTestDate, blockInfo, settings, today)`.
- Wire placement into `workingStep` rule 4 (LOGIC 4.1).
- Repo: `startTestSession(testIds, now)`, `saveTestResult(sessionId, testId, value)` (creates the entry and its single working set; highest-step tests store the reached step's exercise id), `latestTestResults()`, `testHistory()`.
- **Test flow** `/cali/test` (SPEC 13.1–13.3): intro with applicable tests (kit and goal decide optional ones; `showIf` values: `pull_up_below_5`, `goal_handstand_or_push_vertical`, `goal_l_sit`), warm-up card (simple list now; C5 builds the full card — share the component if C5 is done first), one screen per test with the big +1 counter or the hold timer or the step list, rest countdown, skip.
- **Results** `/cali/test/:sessionId` (SPEC 13.4): `StrengthRadar` (SVG, tokens only, text table alternative), per-test results and changes, starting steps with **Move up** (sets the override), training level line, Update my plan (hidden until C4), Done.
- **Progress → Tests tab** (SPEC 13.5).
- Home: "Take the level test" card for people with no test (SPEC 4.5); retest card when `retestDue` (C7 turns it into rule C7 — for now a plain card).

### Tests
- `levelFor` boundaries for every test; highest-step levels.
- Placement for every ladder's rules, including `@result`, `stepAtLeast`, catch-all, and kit fallback.
- The LOGIC 14.7 example end to end (CA-17).
- Profile pull rule (rows and hang capped at 2), "from training" fallback.
- Results never move a ladder down (CA-18).
- Test sessions: count for heat map at weight 1, don't change plan rotation (once C4 exists add that test there), appear in History with the right label.

### Walkthrough
Fresh profile (kit: pull-up bar, floor, wall) → test intro → warm-up → dead hang (timer) → pull-ups (counter, 0) → push-ups (counter, 9) → squat step list → hollow hold → results (radar, starting steps, Move up) → Progress → Tests tab. Both themes; check the +1 button is large and the counter readable at arm's length.

### Acceptance
CA-17, CA-18.

**Out of scope:** onboarding wiring (C4), retest rule C7 proper (C7).

---

## C4 — Plans and onboarding

**Goal.** A person answers a few questions and gets a plan that fits their goal, time and equipment; the plan follows them up the ladders, runs in blocks, and can be edited. New people are welcomed properly; the owner gets the What's new path.

**Read:** SPEC 3, 4.2, 14 (all), 17.3 (goal); LOGIC 10 (all except 10.8–10.10 details), 5.2, 14.6.

Propose **C4a** (generator, plan screens, starting plan sessions, pairs) and **C4b** (wizard, onboarding, editor, plans list) if needed.

### Build

**Domain (`plan.ts`)**
- `generatePlan` (LOGIC 10.1): pick the template from the goal and days (or the chosen template; `home_no_bar` when the kit has none of pull-up bar, rings, low bar; `hybrid2` suggested when the mode is `both` and days = 2), store name, goal, days, minutes, preferred days, level snapshot, block 1 starting next Monday (or this Monday if today is Monday–Wednesday — decide and log), `skillPractice` flag.
- `resolveSlot` / `resolveSession` (LOGIC 10.2): goal skill, support offsets (including `@goalSkill`), `choose` with emphasis preference, fixed exercise, fallback, drop with reason; sets by level and goal adjustments (10.3); prescriptions per entry via `prescribe` (with `deload` from the block week); rest; pair letters; template session `format`.
- `estimateMinutes` / `trimToMinutes` (LOGIC 10.4) with the trimming order and the "About N min" note.
- `nextUp` (rotation, ignoring test and GTG sessions; skill add-on has its own rotation), `blockWeek`, block end detection, `welcomeBack` adjustments (LOGIC 10.7).
- Custom plans: `customSessions` / `customRotation` override the template; `resetToTemplate`.

**Data**
- Repo: `createPlanFromWizard(input, now)`, `startPlanSession(planId, sessionKey, now)` (4.3 flow), `startNewBlock(planId, today)`, plan edits (`updatePlanSessions`, `updatePlanRotation`, `updatePlanBasics`), `archivePlan`, `activatePlan`.
- Starting a plan session sets `isDeload: true` in week 4.

**UI**
- **Next up** card on Calisthenics Home and the plan screen (SPEC 4.2), **Other session** sheet.
- **Plan screen** (SPEC 14.3), **plans list** (14.5), **editor** (14.4: start with add/remove/reorder slots, sets, rest, pair, optional, rotation, basics, reset, live estimate, undo last change).
- **Pair cards** on the session screen (SPEC 7.3) and pair rest behaviour (SPEC 8.4) with the "Rest between pairs" setting.
- **Wizard** (SPEC 14.2) and **onboarding** `/welcome` (SPEC 3) reusing the wizard steps, safety note sheet (3.3), owner What's new path (3.4) replacing C1's temporary card.
- Test results: **Update my plan** (SPEC 13.4).
- Settings → Calisthenics → Goal (SPEC 14.8).

### Tests
- **Plan matrix** (CA-19): every goal × days 2–6 × kits {floor+wall; floor+wall+pull-up bar; full kit} × levels → no empty session, no unavailable exercise, estimates within minutes + 10% or a note, `home_no_bar` chosen when appropriate, skill slots only when the goal has a skill ladder (or the `ul4_plus_skill` handstand default). Write it as a generated test with a compact failure message.
- `resolveSlot` cases: emphasis preference, support offset below 0 drops, fallback, dropped reason text.
- Trimming order (LOGIC 14.6 numbers).
- `nextUp` with gaps, tests and GTG sessions in between (CA-20).
- Block weeks and deload sets; week 4 → C7/C8 conditions true (CA-21; the cards are C7, test the conditions here).
- Welcome back after 10 and 28 days.
- Editor: first edit copies sessions; reset restores (CA-22).
- Onboarding routing: fresh → `/welcome`; existing data → What's new; Back from welcome → gym Home with the setup card.

### Walkthrough
Fresh profile → `/welcome` → Calisthenics → kit (floor, wall, pull-up bar, bands) → goal "My first pull-up" → 3 days, 45 min → Skip test → safety note → plan → Start using → Home Next up → Start → pair card A1/A2 → log a pair → finish → Next up shows the next session. Plan screen, edit (add a slot, change sets, reset). Owner profile → What's new → Take a look → Both → plan. Both themes.

### Acceptance
CA-16, CA-19, CA-20, CA-21, CA-22.

**Out of scope:** circuit/EMOM/AMRAP/Tabata timer and GTG (C5), rule cards (C7).

---

## C5 — Formats, timers, warm-ups and GTG

**Goal.** Sessions start with the right warm-up, conditioning formats run on a clear timer, and greasing the groove takes one tap.

**Read:** SPEC 7.2, 7.5, 9, 15; LOGIC 10.8, 10.9, 10.10, 7.1.

### Build
- `warmup.ts`: `buildWarmup(exercises, kit)` per LOGIC 10.8 (blocks, `ifKit`, `when` conditions), `rampSet(slot, status)`.
- **Warm-up card** (SPEC 7.2) with ticks saved to `warmupDone`, the guided warm-up player (one item per screen; counts or seconds; uses the hold timer component), and the **cool-down** card.
- `formats.ts`: `intervalSchedule(format, params)` for circuit (rounds, rest between rounds, per-exercise work as "until done" phases), EMOM (minutes, alternating slots), AMRAP (one long work phase with round counter), Tabata (20/10 × 8 per exercise, 1 min between exercises); `amrapToSets(rounds, extraReps, slots)`.
- **Interval timer** `/session/:id/timer` (SPEC 9) with phase prompts that log sets, pause/end, wake lock, beeps/vibration, `aria-live`.
- Session `format` set from the template session (`conditioning` template) and from a "Format" choice when starting a free workout ("Straight sets · Circuit · EMOM · AMRAP · Tabata", default straight).
- `gtg.ts`: `gtgSetSize(bestClean, fraction)`, `gtgToday(sessions, today)`, `gtgWarnings(sets, now)`.
- **GTG screen** `/cali/gtg` (SPEC 15.1), **Home card** (15.2) with one-tap log and long-press edit, auto-finishing the GTG session for past days on app open, warnings (15.3). Goal wizard extra "Grease the groove on …" (SPEC 14.2) wired.
- Volume weights for format sets and GTG already exist (C0); confirm in the walkthrough's weekly numbers.

### Tests
- `buildWarmup` for: push-only, pull with bar, planche work (wrists + shoulders), legs, no bands (skips dislocates).
- `intervalSchedule` for each format, including EMOM 10 min × 2 exercises (CA-23) and Tabata structure.
- `amrapToSets` (CA-24).
- GTG: set size rounding, daily session creation, a new GTG session on a new day (CA-25), warnings.
- Timer reducer tests (pause, resume, end, leaving the screen).

### Walkthrough
Plan session with warm-up card → guided warm-up → cool-down. Conditioning plan or free EMOM → timer through 3 phases with logging prompts → end → summary counts. AMRAP → rounds prompt. GTG setup → Home card → 3 taps → sets in History as "GTG". Both themes; timer readable at arm's length.

### Acceptance
CA-23, CA-24, CA-25.

---

## C6 — Progress, records, feed, weekly report and recap

**Goal.** Calisthenics progress is as visible as gym progress, in the same places.

**Read:** SPEC 16; LOGIC 8; original MASTER-PROMPT M4, M6, M8 for how those screens work.

### Build
- Progress tabs: mode chip row where it matters; **Ladders** tab; Tests tab (from C3) placed after Ladders; Exercises tab with calisthenics series (best reps / best hold / added load) and `trend()` on them; Balance stacked by mode/focus.
- **Exercise detail** for calisthenics (SPEC 16.2): ladder chart above, main chart with clean-only best values, added-load series, GTG dots, records, recent sessions with form-broke counts.
- **Feed** (SPEC 16.3) via `domain/cali/feed.ts`, merged into `buildFeed` with a "Calisthenics" filter chip.
- **PR wall** calisthenics cards and filter (SPEC 16.4) reading the same record functions as the summary (test that they agree on sample data, CA-26).
- **Weekly report**: calisthenics sessions by focus, "Ladders this week" section, C findings beside W findings (C findings list is empty until C7; leave the slot wired).
- **Monthly recap**: steps gained, longest hold, best test change, calisthenics sessions.
- **Dev sample data**: extend the sample history generator with 12 weeks of calisthenics on a plan (graduations, a stall, a step down, a test every block, GTG days, a deload, some pain marks), mixed with the existing gym weeks for `both`.
- Performance: the 750-session fixture gains 250 calisthenics sessions; each Progress tab under 500 ms.

### Tests
- Records agreement across summary, PR wall, recap (CA-26).
- Weekly report fixture: a week with gym and calisthenics sessions gives the expected sets per region (with GTG/conditioning weights) and the ladders section (CA-27).
- Feed events for each calisthenics event type, grouped by week.
- Recap numbers on a fixture month.
- Performance tests.

### Walkthrough
Owner profile with sample data → each Progress tab with the mode chips → exercise detail for pull-ups (ladder chart + main chart) → PR wall filter → weekly report → recap. Both themes.

### Acceptance
CA-26, CA-27.

---

## C7 — Suggestion rules and safety

**Goal.** The rule engine knows calisthenics: move up, step down, stalled, pain, foundations, retests, blocks, skill frequency, volume jumps, missed sessions and coming back — with safety first, and advanced skills properly gated.

**Read:** LOGIC 11, 12, 4.8, 3.6 (pain in swap); SPEC 12.1 (locked nodes), 12.2 (prerequisites panel), 20.2; original MASTER-PROMPT M5 (engine, fingerprints, snoozing, Home limits).

### Build
- Rules `C1`–`C12` in `src/domain/rules/` with the engine's existing types, fingerprints, priorities and message templates (LOGIC 11). C2 is target-card only. Register when each runs (LOGIC 11 "Runs" column) alongside the gym triggers; weekly rules share the gym weekly run.
- `safety.ts`: `prerequisitesMet(ladder, step, results, statuses)`, `advancedVisible(ladder, settings, overrides)`, `friendlierExercise(exercise, painJoint, statuses, kit)` (LOGIC 11 C5 note).
- Prerequisite gating in the skill tree, ladder detail (with **I understand, show it anyway** → override + feed event), picker (advanced ladder steps hidden outside search when the setting is off), Too harder sheet (locked reasons), plan generation (C6 rule raised, foundation ladders emphasised until met).
- Swap and Too easy honour pain joints (LOGIC 3.6) — check C1's implementation uses the shared pain window.
- Pain flow: saving a pain mark during a calisthenics session runs S1 and C5 immediately; the logger shows C5's alternative with a one-tap **Switch for today**.
- Home: calisthenics findings merged with gym findings, max 3, safety first (existing ordering); Block finished card gets **Start block N+1**; retest card becomes C7.
- Safety copy exactly as LOGIC 12; ladder notes shown on advanced ladders; wrist note on high-wrist exercises (C1 did the info sheet; confirm).

### Tests
- Positive and negative test for every C rule; snapshot tests for every message template (CA-28).
- C5 with a wrist pain mark after pseudo planche push-ups → incline push-ups (or the parallettes note), swap list excludes wrist-loading exercises for 14 days (CA-29).
- Prerequisites: each anyOf branch, `fromStep`, override recorded and visible; with the setting off the planche ladder is locked; with it on, visible with notes (CA-30).
- Priorities and the Home limit across mixed gym and calisthenics findings.
- Snoozing: a dismissed C3 returns after 14 days or when its fingerprint changes.

### Walkthrough
Sample data with a stall, a below-range pair, a pain mark and a volume jump → Home cards in priority order → dismiss one → C5 from the logger → Switch for today → skill tree locked planche → override → feed entry. Both themes.

### Acceptance
CA-28, CA-29, CA-30.

---

## C8 — Drawings, info sheets and glossary

**Goal.** Every calisthenics exercise has a real equipment drawing and a movement drawing a beginner can recognise, and every unfamiliar word has a plain explanation.

**Read:** SPEC 6.4, 19, 20.3; LOGIC 3.5; `src/components/equipment/drawings.tsx` and `src/components/movement/pictograms.tsx` for the style; original MASTER-PROMPT M9.

### Build
- **7 equipment drawings** (`wall`, `low_bar`, `rings`, `parallettes`, `weight_vest`, `slider`, `vertical_pole`) on the 120 × 90 canvas with the existing classes; remove the fallback map entries as each lands.
- **12 pattern pictograms** for the new patterns (LOGIC 3.5) in the M9 style: end position solid, start position ghosted, one arrow, primary muscles tinted with the day colour.
- **32 pose pictograms** (`cali.<pose>`): tuck / advanced tuck / one-leg / straddle / full for planche, front lever and back lever; frog stand, planche lean; German hang, skin the cat; wall handstand chest/back, wall walk, box pike, freestanding; L-sit family; flag family. Build them from shared limb primitives (one skeleton helper with joint angles) so proportions match. Show the bar or rings where relevant using the equipment drawing's elements.
- `MovementPictogram` resolves `iconKey` `cali.*` first, then the pattern.
- **Contact sheet**: `scripts/contact-sheet.tsx` gains `cali` mode rendering all new equipment, patterns and poses in both themes; review and fix unclear ones.
- **Glossary** `/help/glossary` (SPEC 20.3) with search; `HelpTip` "?" buttons on the listed terms across calisthenics screens.
- Info sheet polish: equipment + movement tiles, coaching list, mistakes, ladder chips, standard, needs with ticks/crosses, tempo, wrist note.

### Tests
- Catalogue: every new apparatus id has a drawing; every new pattern and every `cali.*` pose has a pictogram; no fallback left (CA-31).
- `check:cali-seed` now fails if a pose has no pictogram.
- Glossary search; HelpTip opens the right entry.

### Walkthrough
Contact sheet in both themes (attach the screenshots in the report summary by path); info sheets for tuck front lever, pseudo planche push-up, Nordic negative; glossary search "EMOM".

### Acceptance
CA-31.

---

## C9 — Coach for calisthenics and privacy for others

**Goal.** The owner's daily AI review understands calisthenics; everyone else sees a clear, private app with no network use.

**Read:** the M11 brief (`docs/prompts/M11-GEMINI-COACH.md`) and `docs/COACH.md`; SPEC 1.2, 17.4, 17.5.

### Build
- **Payload:** add an optional `cali` block to the Coach payload (pure builder, same caps and minimisation rules): `trainingMode`; plan (template name, block, week, sessions done this week vs planned); up to 8 ladders trained in the last 28 days (ladder name, current step name, step index/count, progress %, ready to move up, stalled, last 3 session scores); latest test (date, levels per area, changes); GTG totals this week; calisthenics working sets this week. No custom exercise names beyond the seed names (custom names may be personal — send "Custom exercise" instead). Bump the payload `schemaVersion` to 2 and accept 1 on the function for older apps.
- **Reply schema:** add `"skill"` to the `area` enum and nothing else; bump the reply `schemaVersion` to 2; the app accepts 1 and 2. Update the function's validator and system prompt: use ladder steps and standards from the payload, prefer "move up / stay / step down" language, never suggest skipping prerequisites, never contradict C findings in `ruleSuggestions` (include C findings there).
- **Function tests:** payload v1 and v2 accepted; reply with `skill` area validates; calisthenics fixture end to end with the fake Gemini.
- **Others:** Coach row copy for people without a passcode (SPEC 17.4); the Coach card never appears on their Home; walkthrough records network requests for a fresh profile through onboarding, a plan session and the test, and asserts **zero** requests except the How-to link (none tapped) (CA-32).
- **About and privacy** text (SPEC 17.5).
- Deployment notes: the function changed, so the owner must redeploy with `netlify deploy --build --prod` to the same site; update `docs/DEPLOY.md` and `docs/COACH.md`.

### Tests
As above; plus `check:secrets` still passes; the app's payload builder tests with and without calisthenics data.

### Acceptance
CA-32, CA-33.

---

## C10 — Polish, performance, docs and release

**Goal.** Make calisthenics feel finished for strangers and the owner alike, then ship it to the same address without touching anyone's data.

### Build and check
- Full walkthrough: fresh profile (onboarding → test → plan → two sessions → GTG → progress) and owner profile (gym unchanged → What's new → Both → plan → mixed week → weekly report → recap → Coach card). Screenshots of every calisthenics screen at 390 × 844 and 360 × 740 in both themes; fix spacing, truncation, empty states, wording.
- Performance with the 750 + 250 fixture: calisthenics Home, picker, logger, ladder detail, skill tree, plan screen, progress tabs, report, recap — each under the targets (SPEC 21).
- Accessibility: focus order, labels, contrast for `full` and `skill` tokens, reduced motion for timers and the skill tree, `aria-live` on timers.
- Offline: every calisthenics screen works with the network off (CA-34).
- Docs: `README.md` (calisthenics section, how to share the app with friends: send the link, they install it, their data stays on their phone), `docs/CLAUDE-CODE-GUIDE.md`, `docs/DEPLOY.md`, `docs/PROGRESS.md`, `CLAUDE.md`, and a short **user guide** `docs/calisthenics/USER-GUIDE.md` in plain words (how ladders work, what "Form broke down" does, how to take the test, how plans and blocks work, GTG, safety).
- Release: build, `check:secrets`, deploy with the Netlify CLI to the **existing** site (owner runs it; give exact commands), update prompt on the phone, check the owner's data is intact after update, backup reminder.

### Acceptance
CA-34, CA-35, and every earlier CA re-checked in one final pass with results listed.

---

## 8. Cross-cutting details

### 8.1 Data and time
- All domain functions take `today`/`now`. Week = Monday–Sunday local. Block weeks count from `plan.blockStartedOn` (a Monday).
- A session's date is its start date. GTG sessions belong to the local day of their first set.
- Never store derived ladder status, levels or prescriptions except the prescription **snapshot** on entries (SPEC 18.3) and record flags in `entryStats` (rebuildable).

### 8.2 Exercise definitions
- Calculations read the **current** exercise definition and the **effective** ladder (with edits).
- Seed updates bump `caliSeedVersion`, keep `hidden` and `repRangeOverride`, never touch custom exercises, and re-run `check:cali-seed`.

### 8.3 Copy
- SPEC 20 for terms and key strings; MASTER-PROMPT 6.3 for tone. Numbers: "3 × 8–12", "20 s", "+10 kg", "8 each side".
- Every target and every finding has a Why. Safety copy ends with "If it lasts or limits movement, get it checked by a physio or doctor."
- Never say "beast mode", "crush it", "no pain no gain" or similar. Never mention body fat or weight loss in calisthenics copy.

### 8.4 Testing conventions
- Tests in `tests/cali/`, fixtures and builders in `tests/fixtures/cali/` (Appendix C). Test names describe behaviour ("graduates push-ups after 3 × 15 clean in 2 of the last 3 sessions").
- Every worked example in LOGIC 14 is a test with the example number in its name.
- Snapshot tests only for message templates.
- The gym regression test (3.3) runs in every milestone.

### 8.5 Things not to do
- Don't add a `mode` field to sessions; use `day: 'cali'`.
- Don't store ladders, tests, goals or templates in IndexedDB.
- Don't fork shared analytics, records or the rule engine for calisthenics.
- Don't add libraries (charts use the existing Recharts wrappers; audio uses Web Audio; no animation libraries).
- Don't add network requests, analytics or remote images.
- Don't show sample data in production builds.
- Don't use chairs, tables or doors as equipment in any exercise or copy.
- Don't change gym behaviour, routes or copy outside the listed exceptions.

---

## 9. Definition of done for calisthenics

- CA-1 to CA-35 pass.
- Rules C1–C12 are live with tests; every worked example in LOGIC 14 is a passing test.
- A new person can, on their phone, offline: install the app, choose calisthenics, tick their equipment, take the level test, get a plan, train it with pairs, holds and timers, see their steps and progress, move up ladders with clear reasons, mark pain and get a safer option, grease the groove, and save a backup.
- The owner's gym side is unchanged; he can use Both, see one combined body map and weekly report, and get a Coach review that understands his calisthenics.
- Tests, typecheck, build, `check:secrets`, `check:cali-seed` and the walkthrough pass in light and dark.

---

## Appendix A — `CODE-MAP.md` template (write in C0)

```markdown
# Code map for the calisthenics brief
Generated in C0 on <date>. Update whenever a referenced name changes.

| Concept in the brief | Real file | Real export / type | Notes |
| --- | --- | --- | --- |
| Types: Exercise, Session, Entry, SetRow, Settings, SessionDay | src/types/index.ts | … | |
| Dexie class and highest version | src/data/db.ts | GymDB, version N | |
| Repo factory | … | createRepo | split files? |
| Start session / finish session / log set / update set / delete set | … | … | |
| Seed loader | src/data/seed.ts | ensureSeed, SEED, MUSCLES | |
| Apparatus catalogue and drawings | … | … | |
| Movement pictograms | … | … | |
| Body map components and FeltMark/PainMark | … | … | |
| painSafetyMessage / S1 | … | … | |
| Pain window constant | … | … | |
| Swap | src/domain/swap.ts | suggestSwaps | signature |
| Prefill | … | draftFor | |
| Usual exercises / suggested next day | … | … | |
| Stats: entryStat, EntryStat, recomputeStats, rebuildAllStats | … | … | fields |
| effectiveSetsByMuscle, heatLevels | … | … | |
| trend | … | … | |
| computeTarget, nextLoad, GymProfile | … | … | |
| Rule engine: types, runRules, fingerprints, snooze, Home limit | … | … | |
| buildFeed, buildWeeklyReport, buildMonthlyRecap | … | … | |
| PR wall / records | … | … | |
| bodyweightOn | … | … | |
| Backup export/import, CSV export | … | … | |
| Settings screen sections | … | … | |
| Chart wrappers (Recharts) | … | … | |
| Rest timer, wake lock | … | … | |
| Coach payload builder, reply validator, client, function | … | … | |
| Walkthrough helpers | scripts/walkthrough.mjs | … | |
| Sample data generator (dev only) | … | … | |
| Anything this brief assumes that doesn't exist | — | — | proposed adjustment |
```

## Appendix B — Gym regression checklist

Run in every milestone report ("Gym side unchanged: yes"):
- Home in gym mode: discs, Suggested next, Same as last time, Other row, resume card, recent workouts, This week, suggestions, weigh-in, reminders — same as baseline.
- Picker: scopes, usual, groups, search results for "curl" (calisthenics exercises may now appear in search with no Gym tag — they are not gym-only — this is the one expected difference).
- Logger, session, summary for a gym session — same.
- History — same (filter chips appear only when calisthenics sessions exist).
- Progress tabs — same numbers on a gym-only fixture.
- Settings — new rows added (Training mode, My equipment, Calisthenics), nothing removed or moved.
- Weekly report and recap on a gym-only fixture — same numbers.

## Appendix C — Fixture builders

`tests/fixtures/cali/builders.ts`:

```ts
kit(...items: KitItemId[]): KitState
caliSession(date: IsoDate, focus: CaliFocus, entries: EntrySpec[], opts?: { format?: SessionFormat; plan?: {...} }): FixtureSession
// EntrySpec examples:
reps('push_up', [15, 15, 14])                       // three working sets
reps('archer_push_up', { l: [8, 8, 8], r: [8, 8, 7] })
hold('tuck_l_sit', [14, 12, 11])
reps('band_assisted_pull_up', [8, 8, 8], { band: 'red' })
reps('pull_up', [5, 5, 5], { addedKg: 10 })
reps('negative_pull_up', [5, 4, 3], { formBroke: [false, false, true] })
gtg('pull_up', '2026-12-01T09:00', 3)
test('t_push_up', 9)
history(...sessions): CaliHistory                    // builds the index the domain functions take
```

Builders use fixed dates (no `new Date()`), `newId`-compatible deterministic ids, and the seed via `caliSeed.ts`.

## Appendix D — Walkthrough additions (summary)

| Milestone | Profile | Steps |
| --- | --- | --- |
| C1 | Owner, fresh | Try calisthenics link, mode switch, kit, focus disc, picker, logging, hold timer, too hard, swap, summary, history filter |
| C2 | Owner + fixture | Ladders strip, ladder detail, skill tree, move-up target, mixed session, new step badge |
| C3 | Fresh | Full level test, results, Tests tab |
| C4 | Fresh, owner | Onboarding to a plan, Next up, pairs, plan editor, What's new path |
| C5 | Owner | Warm-up player, cool-down, EMOM/AMRAP timers, GTG |
| C6 | Owner + sample data | Progress tabs, exercise detail, PR wall, weekly report, recap |
| C7 | Owner + sample data | Rule cards, C5 switch, locked planche, override |
| C8 | — | Contact sheet, info sheets, glossary |
| C9 | Fresh, owner | Network request recording, Coach card with calisthenics |
| C10 | Both | Full end-to-end in both themes and both widths |

## Appendix E — PROGRESS.md and CLAUDE.md additions (C0 adds them)

`docs/PROGRESS.md` gains a **Calisthenics** table:

| # | Milestone | Status |
| --- | --- | --- |
| C0 | Survey, foundations and data | not started |
| C1 | Mode switch, library, picker and logging | not started |
| C2 | Ladders, prescriptions and the skill tree | not started |
| C3 | Level tests and placement | not started |
| C4 | Plans and onboarding | not started |
| C5 | Formats, timers, warm-ups and GTG | not started |
| C6 | Progress, records, feed, weekly report and recap | not started |
| C7 | Suggestion rules and safety | not started |
| C8 | Drawings, info sheets and glossary | not started |
| C9 | Coach for calisthenics and privacy for others | not started |
| C10 | Polish, performance, docs and release | not started |

`CLAUDE.md` Current status gains: "Calisthenics: brief in docs/prompts/CALISTHENICS-MASTER-PROMPT.md, spec and logic in docs/calisthenics/. Next: C0." and, under rules, the 12 rules of section 3.2 in short form.
