# Gym App — progress log

Claude Code updates this file at the end of every session (see `docs/prompts/MASTER-PROMPT.md`, section 3.5). Tick items as they are finished and verified, not when started.

## Milestones

| # | Name | Status | Date finished | Tests after |
| --- | --- | --- | --- | --- |
| M0 | Skeleton, schema, seed, PWA | Done | 2026-11-11 | — |
| M1 | Logging core (first pass) + swap, equipment pictures, dark mode, how-to, form notes, backup | Done | 2026-11-11 | 53 |
| M1.5a | Choosing and starting | Done | 2026-11-11 | 120 (after fixes 2026-11-12) |
| M1.5b | Logging and finishing | Not started | | |
| M2 | Calculations and entry statistics | Not started | | |
| M3 | Body map: felt and pain | Not started | | |
| M4 | Progress views and charts | Not started | | |
| M5 | Suggestion engine and targets | Not started | | |
| M6 | Weekly analysis, heat maps, body weight goal | Not started | | |
| M7 | Settings, safety and data tools | Not started | | |
| M8 | Progress photos, PR wall, monthly recap | Not started | | |
| M9 | Movement pictograms | Not started | | |
| M10 | Polish, performance and release | Not started | | |

## Checklist

### M1.5a — Choosing and starting
- [x] Day discs: last done line, Suggested next badge, Same as last time, Other option
- [x] Stale workout dialog (6 hours)
- [x] Your usual (2 of last 4, median order, cross-day), Select usual
- [x] Picker sort (56-day frequency, last date, library order), row sub-line, collapsed groups
- [x] Custom exercises (create, edit, validate, machine picker), hide and unhide, Settings → Exercises section
- [x] Walkthrough extended; screenshots checked in light and dark

### M1.5b — Logging and finishing
- [ ] Session: reorder, done state (`Entry.doneAt`)
- [ ] Logger: set type chip, RIR chips, keypad, machine note, L/R for one-side exercises, Done · next exercise, set note, wake lock
- [ ] Finish: auto warm-up rule, body weight prompt (`BodyLog`)
- [ ] History: PR badge, edit past workout
- [ ] Walkthrough extended; screenshots checked in light and dark

### M2 — Calculations and entry statistics
- [ ] `domain/calc.ts`: load types, volume, e1RM, counted sets, entry stats, PR flags, effective sets, trend, body weight on a date
- [ ] Stats computed on finish, recomputed on edit and delete, rebuilt after import
- [ ] Summary and history badges read `prFlags`
- [ ] Spec e1RM example passes (80.0, 79.2, 83.3)

### M3 — Body map
- [ ] Shapes: 23 regions × 2 sides, 14 joints, front and back; coverage test
- [ ] `BodyMap` modes: display, felt, pain, heatmap, select; zoom; list view; accessibility
- [ ] Felt sheet after each exercise; pain sheet; safety message
- [ ] Swap avoids recently painful joints
- [ ] Muscle page; custom exercise form uses select mode

### M4 — Progress views
- [ ] Recharts wrappers; Progress tabs in the URL
- [ ] Exercises list with sparkline and trend; exercise detail with chart, records, recent, how it feels, pain
- [ ] Muscles heat map tab; Balance tab; Body weight tab with weigh-in and measurements
- [ ] Changes feed (`buildFeed`)
- [ ] Dev-only sample data; 750-session speed check

### M5 — Suggestions
- [ ] Gym profile screen; `nextLoad` used everywhere weights move
- [ ] Rule engine, `computeTarget`, 17 rules registered (W1–W4, B1 may finish in M6)
- [ ] Target card and Why? sheet; pre-fill with targets
- [ ] Home suggestion cards; summary targets; S1 banner; dismiss and snooze

### M6 — Weekly analysis
- [ ] Profile and goal
- [ ] W1–W4, B1, G2 complete; deload week
- [ ] Weekly report screen; Home in spec order with This week heat map
- [ ] Felt and pain heat maps with real data

### M7 — Settings and safety
- [ ] Settings regrouped; muscle targets; rep range overrides; count volume by felt
- [ ] Backup counts, reminder, share; sets.csv; rebuild statistics
- [ ] Install banner; update prompt; storage info; error boundary

### M8 — Photos, records, recap
- [ ] Dexie version 2 with migration test
- [ ] Photo capture, resize, timeline, compare, reminder, zip backup (library approved?)
- [ ] PR wall; monthly recap and Home card

### M9 — Movement pictograms
- [ ] 43 patterns + `other`; shown on info sheet and logger; contact sheet reviewed

### M10 — Polish and release
- [ ] Full walkthrough; performance; accessibility; offline; DEPLOY.md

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
| 2026-11-12 | "Your usual" order checked against build-spec 1.2 and the M1.5a brief (logic.md has no usual rule): the code was right, the original data test expected the old count-based order and was wrong. A new test with hand-worked medians now separates median order from count, name and newest-session order | Order is by median position in the sessions where the exercise appears |

## Known issues

- Equipment drawings are schematic line art, not photos.
- 8 exercises have fewer than 3 swap alternatives (Tibialis Raise has none).
- The Exercise Database sheet in Claude has no apparatus column; the code seed is the source of truth for apparatus.
- The picker row's note symbol reads `machineNote`, but nothing can set it until M1.5b (machine note line in the logger).
- Only the search text is not kept when you come back from the Add exercise form; the ticks are.
- The custom exercise form uses a Main/Also/None checklist for muscles until M3 replaces it with the body map.
- Same as last time on Other and Your usual for Other are covered by unit tests but not by the browser walkthrough.
