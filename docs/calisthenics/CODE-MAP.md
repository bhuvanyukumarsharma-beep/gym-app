# Code map for the calisthenics brief

Generated in C0 on 2026-12-12 from the code at commit `17a6fc9` (M11 done, 720 tests). Update whenever a referenced name changes. Where this map and the brief disagree on a name, this map wins.

## Data and storage

| Concept in the brief | Real file | Real export / type | Notes |
| --- | --- | --- | --- |
| Types: Exercise, Session, Entry, SetRow, Settings, SessionDay | src/types/index.ts | `Exercise`, `Session`, `Entry`, `SetRow`, `Settings`, `SessionDay = Day \| 'other'`, `Day = 'push'\|'pull'\|'legs'`, `ExerciseDay = Day \| 'core'` | One file, as the brief assumes. `Session` has `id, day, startedAt, endedAt, status, isDeload, notes?`; `Entry` has `swappedFromId?`, `doneAt?`; `SetRow` as the brief lists. |
| Dexie class and highest version | src/data/db.ts | `GymDB`, `db`; **highest version = 2** (`progressPhotos`) | Calisthenics adds `version(3)` with `plans`. Tables: exercises, exerciseNotes, sessions (`id, startedAt, status, day`), entries, sets, felt, pain, bodyLogs, entryStats, suggestions, progressPhotos, kv. |
| Repo factory | src/data/repo.ts | `createRepo(d: GymDB)`, `repo`, `Repo` | **Not split** (1,189 lines, one object). Calisthenics repo functions live in `src/data/caliRepo.ts` (`createCaliRepo(d, startSession)`, built in C0), exposed as `repo.cali.*`, so repo.ts doesn't grow further. `startSession` became a named function inside `createRepo` so both share it. |
| Start / finish session, log / update / delete set | src/data/repo.ts | `startSession(day, exerciseIds, now)`, `finishSession(id, now, endedAt?)`, `logSet(entryId, NewSet, now)`, `logSides(...)`, `updateSet(id, patch)`, `deleteSet(id)` | `NewSet` is the draft shape; it gains `formBroke`, `band`, `gtg` in C1. |
| Same as last time / usual | src/data/repo.ts + src/domain/session.ts | `startSessionLike(day)`, `lastSessionExercises(day)`, `usualFor(day)` → `usualExercises(sessions, entriesBySession, day)` | All query `where('day').equals(day)`, so `'cali'` sessions never leak into gym days. |
| Suggested next day | src/domain/session.ts | `suggestNextDay(finishedDaysNewestFirst)` | Skips `'other'` only; must also skip `'cali'` (C0). |
| Seed loader | src/data/seed.ts | `ensureSeed(db)`, `SEED`, `MUSCLES`, `MUSCLE_BY_ID`, `muscleLabel` | Runs when kv `seedVersion` changes; keeps `hidden`, `repRangeOverride`. Gym seed = 188 exercises, seedVersion 2. |
| Calisthenics seed | src/data/caliSeed.ts (new, C0) | `CALI_SEED`, `LADDERS`, `LADDER_BY_ID`, `TESTS`, `GOALS`, `TEMPLATES`, `KIT`, `GLOSSARY`, `ladderOfExercise`, `stepIndex`, `ensureCaliSeed` | Reads `src/data/seed/calisthenics.json`. |
| Settings read/merge | src/data/repo.ts | `DEFAULT_SETTINGS`, `getSettings()`, `saveSettings(patch)` | Shallow merge over defaults: the nested `cali` block needs its own merge. |
| Gym profile | src/data/repo.ts, src/domain/loads.ts | `getGym()`, `saveGym()`; kv `gym`; `GymProfile`, `normaliseGym` | |
| Backup export / import | src/data/repo.ts, src/domain/backup.ts | `exportBackup(now)`, `importBackup(raw)`, `wipe()`; `BACKUP_TABLES`, `BACKUP_VERSION = 1`, `validateBackup`, `backupCounts` | `validateBackup` **rejects a file missing any table in `BACKUP_TABLES`**, so `plans` must be optional on import, not added to the required list. Export strips kv `seedVersion`, `coach.passcode`, `coach.latest`. |
| CSV export | src/domain/csv.ts, src/data/repo.ts | `CsvSet`, `CSV_HEADER`, `setsCsv(rows)`, `repo.setsCsvRows()` | |
| Sample data (dev only) | src/dev/sampleHistory.ts, src/dev/loadSample.ts | `generateSample(exercises, today, weeks)`, `loadSampleData(db, repo, now, weeks)` | `npm run check:build` proves it's not in production. |

## Domain (pure)

| Concept in the brief | Real file | Real export / type | Notes |
| --- | --- | --- | --- |
| Time helpers | src/domain/time.ts, src/domain/chart.ts | `isoDateLocal`, `isoDateTimeLocal`, `newId`; `addDays`, `daysBetween`, `weekStartMonday` | Date maths lives in chart.ts. |
| bodyweightOn | src/domain/body.ts | `bodyweightOn(date, logs)`, `latestBodyweight` | 7-day average. |
| Stats: entryStat, EntryStat, recomputeStats, rebuildAllStats | src/domain/calc.ts; src/data/repo.ts (internal) | `entryStat(entry, sets, ex, bw, earlier)`, `EntryStat` (`workingSets, totalSets?, topLoadKg, bestE1rm, volumeKg, bestReps, repsBySet, bestRepsByLoad, prFlags`); `repo.recomputeStats`, `repo.rebuildAllStats`; `STATS_VERSION = 2` | `entryStat` doesn't see the session. |
| effectiveSetsByMuscle | src/domain/calc.ts | `effectiveSetsByMuscle(entries)`, `countsAsSet(set)` | Used only on live sets (not by any screen's weekly numbers). **Weekly sets everywhere else come from stored stats** via `weeklySetsByMuscle` (below), which C0 made read `volumeSetsOf(stat)`. |
| Weekly sets per muscle, heat levels | src/domain/heat.ts | `weeklySetsByMuscle(stats, exById, window, personal?)`, `heatLevels(mode, input)`, `weekWindow`, `volumeLevel` | Sums `EntryStat.workingSets`. Callers: heat map, Balance tab, muscle page, weekly report, recap, rules G1/W1/W2/W4, Coach. |
| Balance | src/domain/balance.ts | `sessionsPerWeek(sessions, today)` (`WeekSessions` push/pull/legs/other), `pushPullPerWeek`, `groupShare` | `sessionsPerWeek` indexes by `s.day`, so it needs a `cali` count. |
| trend | src/domain/calc.ts | `trend(points, today)`, `trendPoints(stats)` | |
| Prefill | src/domain/prefill.ts | `draftFor(...)`, `Draft`, `startWeightKg`, `startReps` | |
| Swap | src/domain/swap.ts | `suggestSwaps(current, all, ctx: SwapContext)` → `SwapOption[]` | Calisthenics swap goes in a separate `domain/cali/swap.ts` (C1). |
| computeTarget, nextLoad, GymProfile | src/domain/rules/target.ts, src/domain/loads.ts | `computeTarget({ exercise, entries, gym, today })` → `TargetResult`, `applyPainCut`; `nextLoad`, `roundToAchievable`, `stepKg` | |
| Rule engine | src/domain/rules/engine.ts, registry.ts, types.ts | `Rule`, `RuleContext`, `HistoryIndex`, `Finding`, `runRules`, `mergeSuggestions`, `snoozeUntil`, `homeSuggestions` (`HOME_RULES`, `MAX_HOME`), `exerciseSuggestions`; `ALL_RULES`, `RULES_BY_ID`, `WHEN` | `RuleId` union in types.ts; C rules get added there. |
| Rules | src/domain/rules/safety.ts, progress.ts, weekly.ts | S1–S3; G1, G2, F1, I1, P1–P5; W1–W4, B1 | W3 "day balance" indexes `days[s.day]` (needs `'cali'` skipped). |
| painSafetyMessage / S1 | src/domain/pain.ts, src/domain/rules/safety.ts | `painSafetyMessage(mark)`, `avoidJointsFrom(marks, today)`, `newPainMark` | |
| Pain window constant | src/domain/constants.ts | **`PAIN_AVOID_DAYS = 14`**, `PAIN_AVOID_MIN_SEVERITY` | The brief's `PAIN_WINDOW_DAYS` is this constant. |
| Swap results | src/domain/constants.ts | `SWAP_RESULTS = 3` | |
| Day labels | src/domain/constants.ts | `DAYS`, `DAY_LABEL: Record<SessionDay \| ExerciseDay, string>`, `DAY_BLURB` | |
| buildFeed | src/domain/feed.ts | `buildFeed(h: FeedHistory, today, labels)`, `filterFeed`, `groupFeedByWeek` | Sessions carry no `day`. |
| buildWeeklyReport | src/domain/weekly.ts | `buildWeeklyReport(input: ReportInput, weekStart)`, `reportWeeks`, `dayHints` | |
| Monthly recap | src/domain/recap.ts | `buildMonthlyRecap(input, month)` (`byDay: Record<SessionDay, number>`), `recapMonths`, `homeRecapMonth` | `byDay` needs `cali`. |
| PR wall / records | src/domain/records.ts, src/domain/chart.ts | `buildRecordCards(stats, exercises, today)`, `NEW_RECORD_DAYS`; `records(stats)`, `repRecords(stats)` | |
| Felt | src/domain/felt.ts | `defaultFelt`, `toFeltMarks`, `personalMuscleWeights` | |
| Format | src/domain/format.ts | `formatSet`, `formatKg`, `pluralize`, `resumeCardLine(day, …)` | |
| Constants | src/domain/constants.ts | every gym threshold | Calisthenics constants: `src/domain/cali/constants.ts`, re-exported. |

## Screens and components

| Concept in the brief | Real file | Real export / type | Notes |
| --- | --- | --- | --- |
| Routes | src/App.tsx | `<Routes>` under `Shell` / `Tabs` | `repo.init()` then `repo.openedApp()` at start. Picker route is `/start/:day`; an unknown `:day` becomes `'other'`. |
| Home | src/screens/HomeScreen.tsx, src/components/HomeCards.tsx | `HomeScreen`; `lastByDay` map, `suggestNextDay` | Recent workouts and the Last session card list every finished session. |
| Picker, Session, Logger, Summary, History | src/screens/PickerScreen.tsx, SessionScreen.tsx, LoggerScreen.tsx, SummaryScreen.tsx, HistoryScreen.tsx | — | Each does `session.day !== 'other' ? <DayDisc day={session.day}/> : …`; `'cali'` will need a branch. |
| Day disc | src/components/DayDisc.tsx | `DayDisc({ day: Day, onClick?, size })` | Uses `data-day` and `DAY_LABEL`. |
| Settings screen sections | src/screens/SettingsScreen.tsx | Appearance, Workout, Me, My gym, Muscle targets, Count volume by what I feel, Your data, Developer (dev only), Photos, Storage, About, Danger zone | Sub-routes: `/settings/gym`, `/settings/profile`, `/settings/targets`. |
| Apparatus catalogue and drawings | src/data/apparatus.ts, src/components/equipment/drawings.tsx, EquipmentGraphic.tsx, ExerciseThumb.tsx | `Apparatus { id, name, aka?, spot, setup }`, `APPARATUS`, `APPARATUS_IDS`, `getApparatus`; `DRAWINGS: Record<string, Drawing>` | `tests/catalogue.test.ts` needs every catalogue id to have a drawing, and every drawing to have a catalogue entry. Already present: floor_mat, flat_bench, dip_station, band, pullup_bar, step_box, ab_wheel, plates, squat_rack. The 7 calisthenics items are drawn since C8. |
| Movement pictograms | src/components/movement/ | `PATTERNS`, `PATTERN_IDS` (43 + `other`), `MovementPictogram`, `PatternPicker`, `figure.ts` | Unknown patterns draw the generic figure. The 12 calisthenics patterns are in caliPatterns.tsx (C8); `resolve.ts` picks exercise drawing → pose → pattern. |
| Body map components and FeltMark / PainMark | src/components/bodymap/ | `BodyMap`, `BodyMapSheet`, `PainSheet`, `MuscleList`, `MuscleSelect`, `shapes.ts`; types `FeltMark`, `PainMark` | |
| Chart wrappers (Recharts) | src/components/charts/ | `ProgressChart`, `Sparkline`, `WeightChart`, `BalanceCharts`, `chartModules.ts` (lazy loaders, `useChartModule`) | Screens never import Recharts. |
| Rest timer, wake lock | src/components/RestClock.tsx; src/state/wakeLock.ts; src/data/hooks.ts | `RestClock({ sinceMs, restSeconds })`; `createWakeLock`; `useWakeLock`, `useNow` | Rest length = `Settings.restSeconds`. |
| Hooks | src/data/hooks.ts | `useExercises`, `useSession`, `useSessionEntries`, `useSessionRows`, `useUsual`, `useSettings`, `useProgressInputs`, `useFeedHistory`, `useTarget`, `useSuggestions`, `useGym`, … | Not split. Calisthenics hooks go in `src/data/caliHooks.ts` (C1+). |

## Coach

| Concept in the brief | Real file | Real export / type | Notes |
| --- | --- | --- | --- |
| Coach payload builder | src/domain/coach.ts | `buildCoachPayload(input: CoachInput, today)`, `payloadHash`, `decideRequest`; `repo.coachPayloadInputs(now)` | Since C9: version 2, `mode` and `cali` inputs, `'cali'` days. |
| Payload / reply validator | src/domain/coachSchema.ts | `validatePayload`, `validateReply`, `CoachDay = 'push'\|'pull'\|'legs'\|'other'`, `PAYLOAD_CAPS` | Shared with the function. Versions 1 and 2 (C9); `replyJsonSchema(version)`, `areasFor(version)`. |
| Client | src/data/coachClient.ts | `requestReview`, `pingCoach` | The only Coach `fetch`. |
| Function | netlify/functions/coach.mts, netlify/lib/coachHandler.ts, gemini.ts, limit.ts | `createCoachHandler`, `DAILY_LIMIT` | |

## Scripts and tests

| Concept in the brief | Real file | Real export / type | Notes |
| --- | --- | --- | --- |
| Walkthrough helpers | scripts/walkthrough.mjs | `shot(name)`, `ok(cond, msg)`, `until(fn, msg)`, `pick(name)`, `plant(rows)`, `hold(locator)`, `idbCount(store)`, `readStore(name)` | `node scripts/walkthrough.mjs [baseUrl] [shotDir]`; screenshots default to `<tmp>/gym-shots`; `SCHEME=light`. 81 screenshots per run. |
| TS script runner | `tsx` (devDependency) | `npm run check:secrets` = `tsx scripts/check-secrets.ts` | `check:cali-seed` uses the same runner. |
| DB tests | tests/*.data.test.ts | `import 'fake-indexeddb/auto'`, `createRepo(new GymDB('test-' + id))` | m8.data.test.ts has a migration test that builds an old-version DB by hand. |

## What the brief assumes that doesn't exist or works differently

| Brief says | Reality | Adjustment |
| --- | --- | --- |
| Weekly sets counted by `effectiveSetsByMuscle` | Counted from stored `EntryStat.workingSets` by `weeklySetsByMuscle` | Add optional `EntryStat.volumeSets` (set only when the calisthenics weights change the count); `weeklySetsByMuscle` and the push/pull share read `volumeSets ?? workingSets`. `workingSets` stays the honest count shown on the summary. |
| `PAIN_WINDOW_DAYS` | `PAIN_AVOID_DAYS` | Use the existing name. |
| repo / hooks split by area? | Neither is split | New `caliRepo.ts` / `caliHooks.ts`. |
| Apparatus entry has "where" | `Apparatus` has `spot` (what it looks like) and `setup` | Add an optional `where` field; write a short `spot` line for the 7 new items. |
| Backup import "treats a missing table as empty" | `validateBackup` refuses a file missing a required table | Keep `BACKUP_TABLES` as the required list; add `OPTIONAL_BACKUP_TABLES = ['plans']`. |
| Gym seed bump re-applies overlays | `ensureSeed` overwrites rows with the gym seed (no `discipline` / `cali`) | `ensureSeed` keeps `discipline` and `cali` from the stored row, as it does `hidden`. |
| `SessionDay` change is enough for the Coach | `CoachDay` excludes `'cali'`; the validator would reject it | Map `'cali'` to `'other'` in `buildCoachPayload` until C9. |

## Built in C0 (2026-12-16)

| What | Where |
| --- | --- |
| Calisthenics types | src/types/index.ts (`SessionDay` gains `'cali'`; new fields on `Exercise`, `Session`, `Entry`, `SetRow`, `Settings`, `EntryStat.volumeSets`) |
| Seed and lookups | src/data/seed/calisthenics.json, src/data/caliSeed.ts (`ensureCaliSeed`, `LADDER_BY_ID`, `TEST_BY_ID`, `DEFAULT_KIT`, `laddersOfExercise` …) |
| Seed check | src/data/caliSeedCheck.ts (`checkCaliSeed`), scripts/check-cali-seed.ts, `npm run check:cali-seed` |
| Storage | src/data/db.ts version 3 (`plans`), src/data/caliRepo.ts (`repo.cali`: kit, plans, overrides, `startCaliSession`, `buildCaliHistory`) |
| Domain | src/domain/cali/constants.ts, volume.ts (`setWeightForVolume`), history.ts (`CaliHistory`), focus.ts (`dayScope`) |
| Equipment | 7 entries in src/data/apparatus.ts (`CALI_APPARATUS_IDS`, `GYM_APPARATUS_IDS` for the gym machine picker) |
| Poses | src/components/movement/caliPoses.ts (`CALI_POSES`, drawn in C8) |
| Fixtures | tests/fixtures/cali/builders.ts (Appendix C plus `saveFixture` and `rowsOf`), tests/fixtures/cali/gymRegressionCali.ts |
| Tests | tests/cali/gymRegression.test.ts, c0.domain.test.ts, c0.data.test.ts |
| Gym baseline screenshots | tests/baseline/gym/ (git-ignored; see its README) |

## Built in C1a (2026-12-16)

| What | Where |
| --- | --- |
| Training mode | src/domain/cali/mode.ts (`startupMode`, `homeKind`, `showModeSwitch`, `trainingModePatch`, `gymHomeExtras`); `repo.cali.applyStartupMode`, called in App.tsx after `repo.init()` |
| Kit | src/domain/cali/kit.ts (`isAvailable`, `missingKit`, `needsText`); src/screens/KitScreen.tsx (`/settings/kit`); `kitLabel` in data/caliSeed.ts |
| Picker | src/domain/cali/picker.ts (`caliPickerGroups`, `FOCUS_FAMILIES`, `FAMILY_LABEL`, `difficultyWord`, `isAdvanced`); src/screens/CaliPickerScreen.tsx; src/screens/AddExercisesRoute.tsx picks the picker for `session/:id/add` |
| Home | src/components/cali/CaliHome.tsx, ModeSwitch.tsx, HomeExtras.tsx (What's new / Set up card, Try calisthenics link); src/components/OpenWorkout.tsx (resume card and dialogs shared by both Homes); HomeCards `kind` prop |
| Data | `repo.cali`: `getHomeFlags`, `dismissWhatsNew`, `dismissTryLink`, `lastSets`, `usualFor`, `lastSessionExercises`, `startLike`; src/data/caliHooks.ts |
| Settings | src/components/cali/TrainingModeSection.tsx; src/screens/CaliSettingsScreen.tsx; src/screens/GlossaryScreen.tsx (`domain/cali/glossary.ts`); `CALI_SAFETY_TEXT` in domain/cali/constants.ts |
| Info sheet | src/components/cali/CaliInfo.tsx inside ExerciseInfoSheet |
| Custom exercises | src/domain/cali/custom.ts (`familyDay`, `blankCaliForm`, `buildCaliMeta`); ExerciseForm gains `discipline` and `caliForm`; `/exercise/new?mode=cali` |
| Labels and colours | domain/cali/focus.ts (`CALI_FOCUS_LABEL`, `workoutLabel`), domain/cali/format.ts (`caliSetsText`, `caliLastLine`); `--full`, `--skill` in index.css; DayDisc, SessionDisc |
| Tests | tests/cali/c1a.domain.test.ts, c1a.data.test.ts, c1a.custom.test.ts, c1a.copy.test.ts; C1a steps at the end of scripts/walkthrough.mjs |

## Built in C1b (2026-12-16)

| What | Where |
| --- | --- |
| Logger | src/screens/CaliLoggerScreen.tsx, picked by src/screens/LogRoute.tsx for a calisthenics exercise in a calisthenics workout; TodaySets `format`/`tags`; SetEditSheet `cali` |
| Hold timer | src/domain/cali/holdTimer.ts (`holdTimerReducer`, `holdTimerView`, `holdTimerCues`); src/components/cali/HoldTimerSheet.tsx; src/state/beeps.ts (Web Audio, vibration) |
| Too easy / Too hard | src/domain/cali/stepSwitch.ts (`stepSwitch`, `ladderStepOf`, `stepSwitchMode`); src/components/cali/StepSwitchSheet.tsx; uses `repo.swapEntry` |
| Swap | src/domain/cali/swap.ts (`suggestCaliSwaps`); SwapSheet `cali` prop |
| Workout, summary, History | EntryCard `cali` prop, SessionScreen, SummaryScreen, HistoryScreen; src/domain/cali/summary.ts (`caliTotals`, `showHistoryChips`, `matchesHistoryKind`); `caliSetText`, `formatHold` in domain/cali/format.ts |
| Tests | tests/cali/c1b.domain.test.ts, c1b.data.test.ts; C1b steps in scripts/walkthrough.mjs |

## Built in C2a (2026-12-17)

| What | Where |
| --- | --- |
| Ladder edits | src/domain/cali/ladderEdits.ts (`effectiveLadder`, `effectiveLadders`, `placeOf`) |
| Ladders | src/domain/cali/ladders.ts (`stepSessions`, `sessionScore`, `graduated`, `workingStep`, `progressWithinStep`, `ladderStatus`, `ladderStatuses`, `stepBadge`); `indexHistory`, `historyAround` in domain/cali/history.ts |
| Prescriptions | src/domain/cali/prescribe.ts (`prescribe` = rows R0–R7 of LOGIC 5, `afterTop`, `addedLoad` through `computeTarget`, `targetSentence`, `targetLine`, `cardTargetLine`, `nextLine`, `toSnapshot`, `draftFromPrescription`, `RX_LABEL`, `RX_EXPLAIN`) |
| Snapshots and transition entries | src/domain/cali/sessionRx.ts (`planSessionRx`, `fromSnapshot`); `repo.cali.refreshSessionRx`, `prescriptionFor`, `ladderStatuses`, `sessionSummary`, `startLikeWithSteps`; `rxFor` in data/caliRepo.ts |
| Records | src/domain/cali/records.ts (`caliStat`, `caliBadges`) → `EntryStat.cali` (STATS_VERSION 3); `refreshNewSteps` in data/repo.ts |
| Summary lines | `ladderProgressLines` in domain/cali/summary.ts; `exercisePhrase` in domain/cali/format.ts |
| Hooks | `useLadderStatuses`, `useEntryRx`, `useRefreshSessionRx`, `useCaliSummary` in data/caliHooks.ts |
| UI | src/components/cali/CaliTargetCard.tsx, StepBadge.tsx, CaliLoggerHeader.tsx, CaliSetExtras.tsx, useCaliDraft.ts; EntryCard `cali.step/target/transition`; SessionScreen `caliCardExtras`; SummaryScreen Ladders, records and Next |
| Tests | tests/cali/c2.domain.test.ts, c2.data.test.ts; C2a steps in scripts/walkthrough.mjs |

## Built in C2b (2026-12-17)

| What | Where |
| --- | --- |
| Ladder views (pure) | src/domain/cali/ladderView.ts (`levelLine`, `nodeState`, `stepStatusText`, `stripLadders`, `treeSections`, `standardShort`/`standardSentence`, `placesOf`, `ladderPickRows`, `prereqStatuses`, `recentStepSessions`, `putOnLadder`, `removeFromLadders`, `insertedAt`, `liveEdits`); `progressOf`, `stepSetCount` in ladders.ts; `stepRank` in picker.ts |
| Ladder page | src/screens/LadderScreen.tsx (`/cali/ladder/:id`); src/components/charts/LadderChart.tsx via `ladderChart` in chartModules.ts |
| Skill tree | src/screens/SkillTreeScreen.tsx (`/cali/skills`) |
| Home strip | src/components/cali/LaddersStrip.tsx in CaliHome |
| Picker | Ladders scope: src/components/cali/LadderScopeList.tsx; `stepText` on PickerRow |
| Info sheet | CaliInfo "On a ladder" + standard; ExerciseInfoSheet shows a chip's exercise in place |
| Your steps | src/components/cali/LadderPlacePicker.tsx on ExerciseFormScreen; `repo.cali.putOnLadder`, `takeOffLadder`; `useLadderEdits`; `ladderEnv` drops edits of deleted exercises |
| Tests | tests/cali/c2b.domain.test.ts, c2b.data.test.ts; C2b steps in scripts/walkthrough.mjs |

## Built in C3a (2026-12-17)

| What | Where |
| --- | --- |
| Level tests (pure) | src/domain/cali/tests.ts (`levelFor`, `placeOnLadder`, `placementOf`, `nearestAvailable`, `strengthProfile`, `trainingStageFrom`, `trainingLevel`, `typicalSets`, `retestDue`, `introRows`, `flowTests`, `nextTest`, `testWarmup`, `stepTestSet`, `testLines`, `startingSteps`, `latestResults`, `resultsAsOf`, `testSessions`); constants in cali/constants.ts; a 0 result weighs 0 in volume.ts |
| Placement | `ctx.placement` set in `ladderEnv` (src/data/caliRepo.ts), read by `workingStep` rule 4 |
| Repo | `repo.cali.startTestSession`, `getTestRun`, `updateTestRun`, `endTestRun`, `saveTestResult`, `openTestResults`, `latestTestResults`, `testHistory`, `testReport`; kv `cali.testRun` (not backed up) |
| Hooks | `useTestRun`, `useOpenTestResults`, `useLatestTestResults`, `useTestReport` in caliHooks.ts |
| Screens | src/screens/TestIntroScreen.tsx (`/cali/test`), TestRunScreen.tsx (`/cali/test/run/:sessionId`), TestResultsScreen.tsx (`/cali/test/:sessionId`) |
| Components | src/components/cali/test/ (TestWarmupCard, TestInputs: RepCounter, HoldTest, StepChoice; TestRest); src/components/cali/StrengthRadar.tsx (radar + ProfileList) |
| Links | `workoutPath` in domain/cali/focus.ts (History, resume card, SessionScreen redirect) |
| Tests | tests/cali/c3.domain.test.ts, c3.data.test.ts; C3a steps in scripts/walkthrough.mjs |

## Built in C3b (2026-12-19)

| What | Where |
| --- | --- |
| Pure | `testTrends`, `testHomeCard` in src/domain/cali/tests.ts; `showTestsTab` in cali/mode.ts |
| Repo and hooks | `repo.cali.testProgress`, `testCard`, `hasTrained`; `useTestProgress`, `useTestCard` in caliHooks.ts (`useHasTrainedCali` went in C6: screens read `hasTrained` with their data) |
| Screens | src/components/progress/TestsTab.tsx (`/progress/tests`), src/components/cali/TestCard.tsx on CaliHome, Retest reminder in CaliSettingsScreen |
| For C4 | `testCard` passes `block: null` to `testHomeCard`; give it the plan's block there |
| Tests | tests/cali/c3b.domain.test.ts, c3b.data.test.ts; C3b steps in scripts/walkthrough.mjs |

## Built in C4a (2026-12-19)

| What | Where |
| --- | --- |
| Plans (pure) | src/domain/cali/plan.ts (`PlanEnv`, `pickTemplate`, `generatePlan`, `planRotation`, `planSessions`, `nextUp`, `lastDone`, `blockWeek`, `isDeloadWeek`, `blockOver`, `planStatusLine`, `breakSince`, `weekStrip`, `placeOn`, `usableStep`, `prescribeSlot`, `stepChange`, `estimateMinutes`, `trimToMinutes`) |
| Sessions of a plan (pure) | src/domain/cali/planSession.ts (`resolveSession`, `resolvePlan`, `skillLock`; types `ResolvedSession`, `ResolvedSlot`, `DroppedSlot`) |
| Pairs (pure) | src/domain/cali/pairs.ts (`cardBlocks`, `pairOf`, `nextInPair`, `pairRestS`) |
| Prescriptions | src/domain/cali/prescribe.ts: rule ids `C12` (welcome back) and `OWN` (own range), `prescribeOwnRange`, `setsRangeText`; `Prescription.ladderId` and `stepIdx` may be null |
| Stored fields | `Plan.level`, `Entry.slot` (`sets`, `restS`, `hold?`) in src/types/index.ts; optional, not indexed; kv `cali.goal` |
| Repo | `repo.cali.planView`, `previewPlan`, `createPlan`, `archivePlan`, `updatePlanLevel`, `startNewBlock`, `startPlanSession`, `planSessionInfo`, `lockedGoals`, `getGoal`; `testCard` uses the plan's block; `repo.startSession(..., entryFields)`; `swapEntry` hands the slot to the new entry |
| Hooks | `usePlanView`, `useActivePlan`, `usePlanPreview`, `useLockedGoals`, `usePlanSessionInfo` in caliHooks.ts |
| Screens | src/screens/PlanWizardScreen.tsx (`/cali/plan/new`), PlanScreen.tsx (`/cali/plan`); src/components/cali/NextUpCard.tsx, PlanSessionCard.tsx; pairs in EntryCard, SessionScreen and CaliLoggerScreen; Next up on SummaryScreen; Update my plan on TestResultsScreen |
| Tests | tests/cali/c4a.domain.test.ts, c4a.data.test.ts; C4a steps in scripts/walkthrough.mjs |

## Built in C4b (2026-12-20)

| What | Where |
| --- | --- |
| Editing a plan (pure) | src/domain/cali/planEdit.ts (`updateSession`, `addSlot`, `removeSlot`, `moveSlot`, `updateSlot`, `setPair`, `renameSession`, `setRotation`, `changeBasics`, `resetToTemplate`, `undoTo`, `goalChange`, `withGoal`); `isEditedSession`, `asTemplate` in plan.ts; `ResolvedSession.edited` in planSession.ts |
| Skill practice (pure) | `SKILL_PRACTICE_KEY`, `skillPracticeSession`, `skillPracticeDue` in plan.ts; `skillWaits` in planSession.ts |
| Welcome flow and wizard answers (pure) | src/domain/cali/onboarding.ts (`welcomeNeeded`, `WELCOME_STEPS`, `readAnswers`, `answersToQuery`, `templateChoices`, `dayChoices`) |
| Repo | `repo.cali.markWelcomeSeen`, `getSafetyAcknowledged`, `acknowledgeSafety`, `setTestReturn`, `getTestReturn`, `activatePlan`, `planRows`, `editPlan`, `planEditor`, `changeGoal`; `getHomeFlags().welcome`; `PlanInput` gains `templateId`, `skillPractice`, `mode`; `PlanView` gains `practice`, `practiceToday`; kv `cali.safetyAcknowledgedAt`, `cali.welcomeSeen`, `cali.onboarding` (not backed up) |
| Hooks | `usePlanRows`, `usePlanEditor`, `useCaliGoal`, `useSafetyAcknowledged`, `useTestReturn` in caliHooks.ts |
| Screens | src/screens/WelcomeScreen.tsx (`/welcome`), PlanEditorScreen.tsx (`/cali/plan/:id/edit`), PlansScreen.tsx (`/cali/plans`); PlanWizardScreen.tsx rebuilt on the shared steps |
| Components | src/components/cali/wizard/ (`steps.tsx`, `PlanResult.tsx`), src/components/cali/plan/ (`SessionEditor`, `SlotSheet`, `AddSlotSheet`, `RotationEditor`, `GoalSheet`), SafetyNoteSheet.tsx (`useSafetyNote`), SkillPracticeCard.tsx, KitEditor.tsx (from KitScreen), src/components/RestoreBackup.tsx |
| Tests | tests/cali/c4b.domain.test.ts, c4b.data.test.ts; C4b `story` blocks at the end of scripts/walkthrough.mjs (`skipWelcome` and `understand` helpers at the top) |

## Built in C5 (2026-12-20)

| What | Where |
| --- | --- |
| Formats and targets (pure) | src/domain/cali/formats.ts (`defaultFormatPlan`, `templateFormatPlan`, `fitFormatPlan`, `formatPlanToday`, `bestClean`, `prescribeTimed`, `timerSlots`, text helpers); `againstClock`, `trainedSessions` in ladders.ts; `setsToday` in prescribe.ts |
| Timer (pure) | src/domain/cali/schedule.ts (`intervalSchedule`, `scheduleSeconds`, `amrapToSets`), intervalTimer.ts (`intervalReducer`, `intervalView`, `intervalCues`, `resumeAfterReload`, `openSets`) |
| Warm-up, cool-down, easy first set (pure) | src/domain/cali/warmup.ts (`buildWarmup`, `cooldownItems`, `warmupPhases`, `itemsPassed`, `rampSet`); `testWarmup` in tests.ts |
| Greasing the groove (pure) | src/domain/cali/gtg.ts (`gtgSuggestedSize`, `gtgExercises`, `gtgToday`, `gtgWarnings`, `gtgCardText`, `gtgHistoryText`) |
| Thresholds | `CALI_TIMER_*`, `CALI_TABATA_*`, `CALI_EMOM_*`, `CALI_AMRAP_REPS`, `CALI_FORMAT_*`, `CALI_CIRCUIT_REST_S`, `CALI_RAMP_SHARE`, `CALI_GTG_*`, `CALI_WARMUP_LEAD_S` in constants.ts |
| Stored fields | `Session.formatPlan` (`FormatPlan` in src/types/index.ts; optional, not indexed); kv `cali.gtg`, and `cali.timerRun` (not backed up) |
| Repo | `repo.cali.setTicks`, `logTimed`, `saveAmrap`, `getTimerRun`, `saveTimerRun`, `endTimerRun`, `startGtg`, `gtgChoices`, `gtgState`, `logGtgSet` |
| Hooks | `useTimerRun`, `useGtg`, `useGtgState`, `useGtgChoices` in caliHooks.ts; `SessionRow.gtg` in hooks.ts |
| Screens | src/screens/IntervalTimerScreen.tsx (`/session/:sessionId/timer`), GtgScreen.tsx (`/cali/gtg`) |
| Components | src/components/cali/timer/ (`useIntervalRun`, `PhaseClock`, `TimerReady`, `FewerSheet`, `TimerResults`), src/components/cali/session/ (`WarmupCard`, `WarmupPlayer`, `CaliSessionCards`, `RampSetButton`, `cardExtras`), FormatSheet.tsx, GtgCard.tsx, `GtgToggle` in wizard/steps.tsx |
| Tests | tests/cali/c5.domain.test.ts, c5.data.test.ts; stories in scripts/walkthrough-c5.mjs, run by scripts/walkthrough.mjs |

## Built in C6 (2026-12-20)

No new tables, stored fields, kv keys or settings: everything is worked out from stats, plans and tests.

| What | Where |
| --- | --- |
| Progress numbers (pure) | src/domain/cali/progress.ts (`exerciseRows`, `recentWork`, `weekFocuses`, `addedWeightBests`, `caliTrendText` and the ladder, bests and added-weight series); `focusName` in focus.ts |
| Records (pure) | `isRecord`, `caliRecordLine`, `newStepName` in src/domain/cali/records.ts |
| Feed, report and recap (pure) | src/domain/cali/feed.ts, called from src/domain/feed.ts, weekly.ts and recap.ts |
| Lift summaries (pure) | src/domain/lifts.ts (`LiftSummary`, `liftSummariesOf`), moved out of repo.ts |
| Repo | `repo.cali.progressData` (`CaliProgress`), `laddersAndTests` |
| Shared live query | src/data/sharedLive.ts: one query for every screen that asks, kept 5 s after the last one leaves; used by `useProgressInputs` (hooks.ts) and `useCaliProgress(enabled)` (caliHooks.ts). `useLaddersAndTests(enabled)`, `useCaliInProgress` |
| Chips | src/components/progress/KindChips.tsx (`useKind`, `kindQuery`, `?show=`) |
| Tabs and pages | src/components/progress/ `LaddersTab`, `CaliRecords`, `CaliExercise`, `CaliReport`; chips and lines added to `ExercisesTab`, `RecordsTab`, `BalanceTab`, `FeedTab`, `BodyWeightTab` |
| Dev only | src/dev/sampleCali.ts; scripts/sample-backup.ts (makes a mixed history to import) |
| Tests | tests/cali/c6.domain.test.ts, c6.data.test.ts; scripts/walkthrough-c6.mjs, perf-cali.mjs, and a mixed-history pass in a11y.mjs |

In gym mode (`useCaliInProgress` is false) none of this shows. C7's findings show in ReportScreen.tsx under This week's findings: `weekly.ts` already lets rule ids starting with C through.

## Built in C7 (2026-12-21)

No new tables, kv keys or settings. Suggestions (derived, never backed up) gain optional fields: `link.type` 'ladder' | 'test' | 'plan', `action` 'start_block' | 'change_plan', `days`, `swapTo`, `group`, `lead`.

| What | Where |
| --- | --- |
| Rules C1, C3–C12 (pure) | src/domain/rules/cali.ts (`CALI_RULES`, `CaliRuleData`), sentences in caliMessages.ts, registered in registry.ts (`WHEN`); `isCaliRule`, one card per `group` in engine.ts |
| Gym rules on gym workouts only | src/domain/rules/gymOnly.ts (`gymHistory`, `gymOnly`) |
| Foundations and pain (pure) | src/domain/cali/safety.ts (`prereqStatuses`, `foundationHow`, `ladderGate`, `stepLocker`, `skillVisibility`, `recentMark`, `redFlag`, `friendlierExercise`); `LadderCtx.lock` in ladders.ts |
| Change plan | `fewerDaysQuery` in src/domain/cali/onboarding.ts |
| Repo | `ruleData`, `refreshCali`, `ladderStatuses` (`gate`, `open`) in caliRepo.ts; past workouts read once in repo.ts (`pastOf`) |
| Hooks | `useSkillVisibility` in caliHooks.ts; `useSuggestions` leaves C cards out in Gym mode |
| Components | src/components/cali/FoundationsPanel.tsx; SuggestionCard.tsx (`onSwitch`); CaliSessionCards.tsx (welcome back); BodyMap.tsx (`jointsOnTop`) |
| Tests | tests/cali/c7.safety.test.ts, c7.rules.test.ts, c7.data.test.ts; scripts/walkthrough-c7.mjs, c7-backups.ts |

## Built in C8 (2026-12-22)

No new tables, kv keys, settings or libraries. `PatternDef` gains optional `hold` (one figure, no arrow) and `overlay` (drawn in front of the figure).

| What | Where |
| --- | --- |
| Equipment drawings | 7 calisthenics drawings in src/components/equipment/drawings.tsx; `APPARATUS_DRAWING_FALLBACK` removed |
| Patterns and poses | src/components/movement/caliPatterns.tsx (`CALI_PATTERN_IDS`, `CALI_PATTERNS`), caliPoseDrawings.tsx (`POSE_DRAWINGS`), poseKit.ts (legs, `placeAt`), scenery.tsx (bars, rings, wall, pole, parallettes …) |
| Exercise drawings | src/components/movement/exerciseDrawings.tsx (`EXERCISE_DRAWINGS`, `EXERCISE_DRAWING_OF`) |
| Which drawing | src/components/movement/resolve.ts (`ALL_PATTERNS`, `resolveMovement`); `MovementPictogram` props `iconKey`, `exerciseId`; `usesCaliDrawings` in domain/cali/mode.ts |
| Help | src/components/cali/HelpTip.tsx; `HELP_TERMS`, `glossaryEntry`, `glossaryTermsIn` in domain/cali/glossary.ts; used in FormatSheet, PlanScreen, GtgCard, CaliLoggerHeader, CaliInfo |
| Seed check | caliSeedCheck.ts checks every apparatus, pattern and icon pose has a drawing |
| Tests | tests/cali/c8.drawings.test.ts, c8.glossary.test.ts; scripts/walkthrough-c8.mjs; contact sheet `cali` mode |

## Built in C9 (2026-12-22)

No new tables, kv keys, settings, libraries or requests. Payload and reply `schemaVersion` 2 (1 still accepted by the function).

| What | Where |
| --- | --- |
| Calisthenics block (pure) | src/domain/cali/coachBlock.ts (`buildCaliCoachBlock`, `coachExerciseName`, `CUSTOM_EXERCISE_NAME`); types `CoachCali`, `CoachCaliLadder` in coachSchema.ts |
| Inputs | `repo.cali.coachInput(now)`; `repo.coachPayloadInputs(now)` adds `mode` and `cali` |
| Versions | coachSchema.ts (`COACH_SCHEMA_VERSIONS`, `replyJsonSchema`, `validateReply(raw, version?)`), coachPrompt.ts (`coachInstruction(version)`), netlify/lib/gemini.ts asks in the payload's version |
| Others | CoachSettings.tsx (`COACH_PRIVATE_TEXT`), CoachCard.tsx (needs a passcode), CaliHome.tsx (the card) |
| Tests | tests/cali/c9.coach.test.ts, c9.data.test.ts; scripts/walkthrough-c9.mjs, c9-backups.ts |

## Built in C10 (2026-12-23)

No new tables, kv keys, settings, libraries or requests. Version 1.1.0 (`package.json`, shown in Settings → About).

| What | Where |
| --- | --- |
| Hold timer for screen readers and reduced motion | holdTimer.ts `holdTimerAnnouncement` (one live line: count-in, running, target reached, stopped); HoldTimerSheet.tsx hides the ring with `motion-reduce:hidden` |
| Long names wrap instead of cutting off | PageHeader.tsx `wrap` (calisthenics exercise page, plan, skill tree; gym screens keep one line); PickerRow.tsx step and last lines wrap |
| Gym fixes approved in C10 | PageHeader line height (tails of g and y), Front/Back and Strength/Volume 48 px, RepRangeEditor steppers stacked, `BodyMap` `jointsOnTop` on by default |
| Screen pass (CA-35) | scripts/cali-shots.mjs with scripts/c10-backups.ts (the longest names in the seed) |
| Speed | scripts/perf-cali.mjs (calisthenics Home, picker, ladder, skill tree, plan), scripts/perf-cali-domain.ts (prescription, all ladders, a plan; each under 50 ms) |
| Offline (CA-34) | scripts/offline.mjs, second part: a calisthenics phone |
| Accessibility | scripts/a11y.mjs: calisthenics screens and the hold timer; no "known" exceptions left |
| Docs | docs/calisthenics/USER-GUIDE.md, README (calisthenics, sharing), DEPLOY (release steps, checks) |
| Tests | tests/cali/c10.a11y.test.ts |
