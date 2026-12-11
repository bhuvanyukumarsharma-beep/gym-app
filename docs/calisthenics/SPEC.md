# Calisthenics — product and screen specification

> This is the calisthenics equivalent of `docs/build-spec.md`. It says **what** the calisthenics feature does: screens, behaviour, data, copy and acceptance checks. Numbers and rules live in `docs/calisthenics/LOGIC.md` (cited as "cali-logic 5.3"). How to build it, milestone by milestone, lives in `docs/prompts/CALISTHENICS-MASTER-PROMPT.md`.
>
> Sections are numbered (cali-spec 1, 2, …). Acceptance checks are numbered CA-1, CA-2 … in section 22 and referenced from the milestones.

---

## 1. Summary

### 1.1 What we're adding

Gym App gets a second training mode, **Calisthenics**, inside the same app, the same database and the same design. A person chooses **Gym**, **Calisthenics** or **Both** the first time they open the app, and can switch any time.

Calisthenics mode gives:

1. **A library of bodyweight exercises** (156 in total: 126 new and 30 existing gym exercises that also count as calisthenics), each with a drawing of its equipment, a drawing of the movement, plain coaching cues and common mistakes.
2. **Progression ladders** (19) that show where the person is on each movement — "Step 5 of 9: pull-ups" — what the standard is for moving up, and the next step.
3. **Logging** built for bodyweight work: reps or hold time, a hold timer, added weight, bands, a "Form broke down" flag, per-side counts, "Too easy" and "Too hard" buttons.
4. **Level tests** that place a new person on the right step of each ladder and give a strength profile from 1 to 5 for push, pull, legs, core and skills.
5. **Plans** made for the person from their goal, days per week, session length and equipment — or built by hand — running in four-week blocks with a lighter fourth week and a retest.
6. **Workout formats**: pairs, circuits, every-minute-on-the-minute, as-many-rounds-as-possible, Tabata, and greasing the groove.
7. **Progress**: a skill tree, a chart per ladder, records ("New step: archer push-ups"), the strength profile over time, and everything the gym side already has (body map, heat map, weekly report, recap, photos).
8. **Suggestions with reasons**: move up, step down, stalled, pain on a movement, missing foundations, retest due, deload, volume jumps.

### 1.2 Who it is for

Until now the app had one user, its owner. Calisthenics is for **the owner and other people** who open the same web address and install it on their own phone. There are no accounts: each person's data lives on their own phone, exactly as today. Consequences:

- A **first-run flow** for new people (cali-spec 3). The owner, who already has data, never sees it; he gets a one-time "New: Calisthenics" card instead.
- **Plain words** everywhere, with a glossary and "?" help on unfamiliar terms (seed `glossary`).
- **Safety copy** shown once to everyone (cali-logic 12.1), soft gates on advanced skills (cali-logic 4.8, 12.6).
- The **Gemini Coach stays private to the owner**. Other people see it as unavailable unless they have the passcode. The app never offers to use someone else's key.
- **No new network use**: everything stays offline except the How-to link and, for the owner, the Coach function.

### 1.3 Principles

1. **Progress = harder versions.** The ladder is the centre of every calisthenics screen.
2. **Shared body, separate routines.** Muscles, pain, body weight, photos and records are shared across modes. Usual exercises, plans, the Home layout and "Same as last time" are per mode.
3. **Never lose data, never surprise the owner.** The gym side looks and behaves exactly as before when the mode is Gym.
4. **Explain every number.** Every target has a "Why?".
5. **Safe by default.** Foundations before skills, wrist warm-ups when needed, pain shifts the plan.
6. **One tap per set**, as on the gym side.

### 1.4 Out of scope (say no, kindly, if asked during the build)

Accounts, syncing between phones, sharing workouts with friends, leaderboards, video, pounds, other languages, push notifications or reminders (not reliable for a web app), AI-generated plans (plans are rule-based; the owner's Coach comments on them in C9), nutrition targets.

---

## 2. Modes, navigation and routes

### 2.1 The training mode setting

`Settings.trainingMode: 'gym' | 'cali' | 'both'`, default `'gym'` for an existing install with data and unset for a fresh install (triggers onboarding). It decides what Home shows:

| Setting | Home shows | Mode switch on Home |
| --- | --- | --- |
| `gym` | The current gym Home, unchanged | Hidden (a small "Calisthenics" link at the bottom of Home opens the switch once; see 4.6) |
| `cali` | Calisthenics Home (cali-spec 4) | Hidden |
| `both` | A segmented control at the top: **Gym** · **Calisthenics**; the last choice is remembered (`Settings.homeMode`) | Shown |

Changing the setting never changes data.

### 2.2 What is shared and what is separate

| Thing | Shared across modes | Per mode |
| --- | --- | --- |
| Exercises table | ✓ (one library; `discipline` decides where each appears) | |
| Sessions, entries, sets | ✓ (one history) | Home lists, usual exercises, "Same as last time", suggested next |
| Body map, felt, pain, S1 | ✓ | |
| Weekly sets per muscle, heat map, W rules | ✓ (both modes count) | |
| Body weight, measurements, goal | ✓ | |
| Photos, PR wall, monthly recap | ✓ (records of both kinds) | |
| Progress tabs | ✓ (with a mode filter chip) | Ladders and Tests tabs exist only when calisthenics is used |
| Plans, ladders, tests, GTG, kit | | Calisthenics only |
| Gym profile (plates, dumbbells) | | Gym only (used by added-load mode if present) |
| Suggestions on Home | ✓ (max 3 total, safety first) | |
| Backup | ✓ (one file) | |

### 2.3 Session day for calisthenics

Calisthenics sessions are stored with `Session.day = 'cali'` (a new value of `SessionDay`) and a `Session.caliFocus` (cali-spec 18.2). The `day` field is already indexed, so the gym side's queries by `push`, `pull`, `legs` and `other` never see calisthenics sessions, and calisthenics queries use `where('day').equals('cali')`. Code that maps every `SessionDay` (labels, colours, discs) must handle `'cali'` explicitly; TypeScript will point to each place once the union changes.

### 2.4 New routes

Existing routes stay. New ones:

| Route | Screen | Section |
| --- | --- | --- |
| `/welcome` | First-run flow (only when no data and no `trainingMode`) | 3 |
| `/cali` | Calisthenics Home (also reachable as Home when the mode is cali) | 4 |
| `/cali/start/:focus` | Picker in calisthenics mode for a free workout | 6 |
| `/cali/plan` | Current plan: next up, week view, block | 14.3 |
| `/cali/plan/new` | Plan wizard | 14.2 |
| `/cali/plan/:id/edit` | Plan editor | 14.4 |
| `/cali/plans` | All plans (active and archived) | 14.5 |
| `/cali/skills` | Skill tree | 12.1 |
| `/cali/ladder/:id` | Ladder detail | 12.2 |
| `/cali/test` | Level test flow | 13 |
| `/cali/test/:sessionId` | Test results | 13.4 |
| `/cali/gtg` | Greasing the groove settings and today's log | 15 |
| `/session/:id/timer` | Interval timer for circuit, EMOM, AMRAP, Tabata sessions | 9 |
| `/help/glossary` | Glossary | 20.3 |
| `/settings/kit` | My equipment | 17.2 |
| `/settings/calisthenics` | Calisthenics settings | 17.3 |

`/session/:id`, `/session/:id/log/:entryId`, `/session/:id/summary`, `/history`, `/progress/*` are reused; they adapt when the session is a calisthenics session.

### 2.5 Bottom navigation

Unchanged: Home, History, Progress, Settings. Calisthenics screens are reached from Home and Progress, not from a new tab.

---

## 3. First run and onboarding

### 3.1 When it shows

On app start, if there is **no session, no body log and no `trainingMode` setting**, open `/welcome`. If the person backs out, Home opens in Gym mode with a card "Set up calisthenics" (so nothing is forced). Existing users never see `/welcome`.

### 3.2 Screens

Each screen has one question, a big primary button at the bottom, **Back**, and **Skip** where allowed. Progress dots at the top (5 dots).

1. **Welcome.** Title: "Track your training, see your progress". Body: "Log workouts in a few taps, see how each movement is improving, and get clear next steps. Your data stays on this phone." Button: **Get started**. Small link: "I already have a backup" → restore flow (existing).
2. **What do you train?** Three large cards with a picture each (plate disc for Gym, a figure on a bar for Calisthenics, both for Both):
   - **Gym** — "Machines, barbells and dumbbells"
   - **Calisthenics** — "Bodyweight: bars, rings, floor"
   - **Both** — "Some of each"
   Gym → saves `trainingMode: 'gym'`, shows the safety note (3.3), goes to Home. Calisthenics or Both → next.
3. **What do you have?** The kit checklist (cali-spec 17.2) with drawings, grouped "At home", "At a park or gym". Floor is ticked and locked; wall is ticked. Bands get an optional "How many bands?" follow-up. Button: **Next**. Copy under the list: "You can change this any time in Settings."
4. **What's your goal?** The 11 goals from the seed as cards with a one-line blurb (`goal.blurb`). Advanced goals (muscle-up, front lever, planche) show "Needs a base first" when no test has shown the prerequisites; choosing them is allowed (the plan builds the base).
5. **How often and how long?** Days per week: chips 2–6 (default 3). Session length: chips 20, 30, 45, 60, 75 minutes (default 45). Preferred days: seven day chips (optional), pre-ticked spread across the week by the number of days.
6. **Find your level.** Two options:
   - **Take a short test** (about 15–20 minutes, cali-spec 13) — recommended.
   - **Skip for now** — "Start from the easier steps and let the app adjust as you log." (placement falls back to the first step of each ladder; training level beginner).
7. **Your plan.** The generated plan (cali-spec 14.3 summary card): name, days, each session's exercises with their step, estimated minutes. Buttons: **Start using this plan** and **Change something** (back to step 4).

The safety note (3.3) is shown before step 7, once.

### 3.3 Safety note

A sheet with the text from cali-logic 12.1 and one button **I understand**. Stored as `kv` key `cali.safetyAcknowledgedAt`. Also shown, read-only, in Settings → About.

### 3.4 Owner path ("What's new")

When the app updates to a version with calisthenics and the person already has data (`trainingMode` unset, sessions exist), set `trainingMode: 'gym'` silently and show a one-time Home card:

> **New: calisthenics**
> Bodyweight ladders, plans and level tests. Your gym data is unchanged.
> **Take a look** · **Not now**

**Take a look** opens a short version of onboarding (steps 2–7, with Gym/Both/Calisthenics where Both is pre-selected). **Not now** hides the card (stored in `kv`). The Settings → Training mode row is always there.

---

## 4. Calisthenics Home

### 4.1 Order (top to bottom)

1. Date and the mode switch (if `both`).
2. **Resume card** if a workout is open (existing component, shows the focus label for calisthenics sessions).
3. **Next up** card (plan) — or **Make a plan** card (no plan).
4. **Focus discs** for free workouts (4.3).
5. **Suggestions** (≤ 3, shared with gym; cali-logic 11).
6. **Ladders** strip: up to 4 ladder chips (4.4).
7. **GTG** card if a GTG exercise is set (cali-spec 15).
8. **This week** heat map (existing component) with "3 sessions so far · Full 2 · Skill 1".
9. **Retest** card when due (C7) / **Block finished** card (C8).
10. **Last session** (existing component; focus label for calisthenics).
11. **+ Weigh-in** (existing).
12. **Install** / **backup** reminders (existing).

### 4.2 Next up card

The one bold element on this screen, in the plate style: a large disc in the session's focus colour with the session name ("Full body A"), and beside it:

- "Week 2 of 4" (or "Deload week" in week 4).
- The first three exercises with their step labels ("Negative pull-ups · Push-ups · Split squats") and "+ 4 more".
- Estimated time ("About 45 min").
- **Start** (primary).
- **Other session** (secondary) → a sheet listing the plan's sessions, with the rotation order and "last done".

Empty (no plan): disc "Plan" in the full-body colour, text "Get a plan made for your goal, days and equipment.", **Make a plan** → `/cali/plan/new`. Under it: "Or train freely with the discs below."

### 4.3 Focus discs

A row like the gym discs, smaller: **Full**, **Push**, **Pull**, **Legs**, **Core**, **Skills**. Each shows "Last: Thu 19 Nov · 6 exercises" or "Not done yet" and, when it has history, a **Same as last time** link. Tapping a disc opens the calisthenics picker with that focus (`/cali/start/:focus`). Colours: push red, pull blue, legs yellow, core grey (existing), full green, skills violet (new tokens, cali-spec 19).

### 4.4 Ladders strip

Horizontally scrolling chips, one per ladder trained in the last 28 days (most recent first, max 4, then "All ladders →" to the skill tree). Each chip: ladder name, current step name, a thin progress bar (cali-logic 4.4), and a dot when a C1 "ready to move up" finding exists for it. Tap → ladder detail.

### 4.5 Empty Home (new person, no plan, no sessions)

Only the Make a plan card, the focus discs and a "Take the level test" card ("Find the right starting steps in about 15 minutes").

### 4.6 Gym Home additions

When `trainingMode` is `gym`, the gym Home is unchanged except a small text link at the bottom, under recent workouts: "Try calisthenics" → the short onboarding (3.4). It disappears after the person chooses Calisthenics or Both, or dismisses it.

---

## 5. Free workouts and "Your usual"

- A free workout is a calisthenics session started from a focus disc, without a plan. `caliFocus` = the disc's focus.
- **Your usual** in the calisthenics picker works like the gym rule (2 of the last 4 sessions of that focus, ordered by median position) but over calisthenics sessions of that focus.
- **Same as last time** starts a session with the same exercises as the last finished session of that focus. If an exercise has since moved up a ladder step, it uses the **current working step** instead and says so in a toast ("Using pull-ups instead of negative pull-ups: you moved up.").
- Prescriptions apply to every ladder exercise in a free workout (cali-logic 5.7).

---

## 6. Picker in calisthenics mode

### 6.1 Layout

Same component as the gym picker (`PickerScreen`) with a calisthenics configuration.

- **Search** across the whole library (gym and calisthenics), as today. Results show a small "Gym" tag on gym-only exercises.
- **Scope chips:** "This focus" (default) · "Ladders" · "Everything".
- **Kit toggle:** "Only what I have" (on by default). When on, unavailable exercises are hidden from lists (still found by search, shown greyed with "Needs rings").
- **Your usual** (5).
- **Groups:** by family (Push-ups, Dips, Handstand push-ups, Pull-ups, Rows, Squats …), each group ordered by ladder step, then difficulty. A family group starts collapsed if it has more than 8 rows (gym rule).

### 6.2 Row anatomy

Equipment thumbnail (existing `ExerciseThumb`), name, and one line of status:
- On a ladder: "Step 4 of 9 · Your step" (bold), or "Step 6 of 9 · Next" or "Step 3 of 9 · Done", or "Step 2 of 9".
- Last time: "Last: 8, 8, 7 · 3 days ago" (reps) or "Last: 20 s, 18 s · 3 days ago" (holds), or "Not done yet".
- A small badge "Skill" for skill exercises and "Advanced" for advanced ladders.
Info button → info sheet (6.4). Tick to add.

### 6.3 "Ladders" scope

One row per ladder instead of per exercise, showing the **working step** ("Pull-up ladder · Negative pull-ups · 60%"). Ticking a ladder adds its working step (or the prescribed step if C1 says move up). This is the fastest way to build a session from ladders.

### 6.4 Exercise info sheet (calisthenics)

Extends the existing sheet:
- Equipment tile and **How it moves** pictogram (M9 style; new pictograms in C8).
- Name, family, difficulty as words (1–3 Easy, 4–6 Moderate, 7–8 Hard, 9–10 Very hard).
- **Coaching** (`cali.coaching`) as a short numbered list; **Common mistakes** (`cali.mistakes`).
- **On ladders:** each ladder containing the exercise, with "Step 4 of 9", the previous and next steps as tappable chips ("Easier: incline push-ups", "Harder: diamond push-ups").
- **Standard to move up** ("3 sets of 15 clean reps, in 2 sessions").
- **Needs:** kit items, with missing ones marked.
- Tempo if any; wrist note for high wrist load ("Parallettes keep the wrist straighter").
- Expected muscles (body map display mode, existing).
- Your last 3 sessions (existing), form note (existing), How-to link (existing).
- Hide / Edit (custom only) as today.

### 6.5 Custom calisthenics exercises

The existing custom-exercise form gets, when opened from calisthenics mode:
- Discipline (defaults to Calisthenics).
- Measure: reps or hold (seconds).
- One leg or arm at a time (unilateral).
- Family (picker with plain names).
- "Can add weight" toggle.
- Needs (kit checklist).
- Optional "Put it on a ladder": choose a ladder and "between step X and Y"; stored as a ladder edit (cali-spec 18.4). Its range and standard default from the neighbouring steps and can be edited.

---

## 7. Session screen (calisthenics)

### 7.1 Header

Focus disc (small) and name ("Full body A" for plan sessions, "Pull" for free ones), "Week 2 of 4" for plan sessions, elapsed time, **Finish**.

### 7.2 Warm-up card

At the top, collapsible, built by `buildWarmup` (cali-logic 10.8): block names with items and amounts ("Wrists · Wrist circles 10 · Palm rocks 10 · Back-of-hand stretch 20 s"). Each item has a tick. A **Start warm-up timer** button plays the items as a guided list (one screen per item with a count or timer) — optional. Ticks are saved to `Session.warmupDone`. The card collapses to "Warm-up done" when all are ticked; it never blocks logging.

### 7.3 Exercise cards

As the gym session screen, plus:
- **Pair grouping:** slots sharing a pair letter show as one card with two halves, labelled A1 / A2, and the line "Alternate: A1, rest 45 s, A2, rest 45 s". Tapping a half opens the logger for that exercise.
- **Step badge:** "Step 4 of 9" under the name; a small green dot and "Ready to move up" when C1 applies.
- **Target line:** "Target 3 × 8–12 · aim 10, 9, 9".
- **Mixed (transition):** the card shows the new step and a "Finish with: push-ups × 15" line (a linked second entry, cali-spec 18.3).
- **Too easy** and **Too hard** buttons (small, secondary) on each card, plus **Swap** (the existing swap, using calisthenics rules, cali-logic 3.6).
- Sets logged so far as compact chips ("10 · 9 · 9" or "20 s · 18 s").

### 7.4 Bottom of the session

**Add exercise** (picker in add mode), **Cool-down** card (optional, ticks only), **Finish**.

### 7.5 Formats

- **Straight** and **pairs**: as above.
- **Circuit / EMOM / AMRAP / Tabata**: the session screen shows the list of exercises with targets and a big **Start timer** button that opens the interval timer (9). Sets can still be logged by tapping an exercise.

---

## 8. Logger (calisthenics)

The existing logger screen with a calisthenics layout when the exercise has `discipline` `cali` or `both` **and** the session is a calisthenics session. In a gym session, `both` exercises use the gym logger as today.

### 8.1 Top

- Equipment tile and How it moves pictogram, name, step badge, ladder name as a link.
- **Target card** (from the prescription): "Target: 3 × 8–12. Last time 10, 9, 8. Aim for 10, 9, 9." **Why?** opens the sheet with `why` lines and the rule's one-line explanation. In deload: "Deload week: 2 sets, stop well before your limit." In transition: "Today: 2 sets of diamond push-ups, then 1 set of push-ups."
- Cue line, How-to link, form notes (existing).
- **Too easy** / **Too hard** / **Swap** buttons.

### 8.2 The draft row

- **Reps** stepper (measure reps) or **Seconds** stepper with **Hold timer** button (measure time_s).
- **Side** L / R chips for unilateral exercises (existing).
- **+ Add weight** (only if `cali.addLoadOk`): reveals a kg stepper for added weight (0.5 kg steps or the gym profile steps). Hidden again when set to 0.
- **Band** chips (only for band exercises): the person's bands from the kit, strongest first.
- **Form broke down** toggle (off by default). Helper text when on: "This set won't count towards moving up."
- **Warm-up** toggle (existing).
- **RIR** chips if RIR is on (existing setting).
- **Log set** — big button, one tap per set.

### 8.3 Hold timer

A sheet over the logger (cali-logic 6.3):
- Big seconds counter in the `num` font, the target as a ring that fills, "Target 20 s".
- **Start** → 3-2-1 count-in with beeps → counting. **Stop** saves to the draft and closes; **Log** saves and logs in one tap.
- If the person leaves the screen while the timer runs, it stops and keeps the time in the draft.
- Count-down mode (setting): counts down from the target and auto-stops with a long beep.

### 8.4 Rest timer

Existing rest timer, started after **Log set**, using the prescription's rest. In pairs, logging A1 starts a rest of half the slot rest and shows "Next: A2 · Pull-ups" with a button to jump there.

### 8.5 Too easy / Too hard

Opens a small sheet: "Switch to archer push-ups for today?" with the next or previous **available** step and its range. Confirm → replaces the entry (no sets yet) or adds the new exercise after it (sets logged), using the existing swap mechanism. The ladder's working step updates naturally once 2 working sets are logged on the new step (cali-logic 4.7). If there is no easier or harder available step, the sheet explains why ("No harder step with your equipment. Add weight instead?").

### 8.6 Felt and pain

Unchanged: **Done · next exercise** opens the felt sheet pre-filled from expected muscles; **Mark pain** opens the pain map. A pain mark on a joint this exercise loads shows the C5 suggestion straight away ("Try incline push-ups for now").

---

## 9. Interval timer

`/session/:id/timer` for circuit, EMOM, AMRAP and Tabata sessions. Driven by `intervalSchedule` (cali-logic 10.10).

- Full-screen, high-contrast, large numbers. Current phase name ("Work: push-ups × 10" / "Rest"), time left, next phase, round counter ("Round 2 of 4" or "Minute 7 of 14").
- Beeps at 3-2-1 before each phase change; vibration where supported; wake lock on.
- **Pause** and **End**. Leaving the screen pauses.
- **Logging:** circuit and EMOM: after each work phase, a quick "Done ✓ / Fewer…" prompt logs the set with the target value (or the edited value). AMRAP: at the end, ask "How many full rounds?" and "Extra reps in the next round?", stored on the session (`amrapRounds`, `amrapExtraReps`) and turned into sets per exercise (rounds × target, plus extras). Tabata: optional reps per interval.
- Sets logged in these formats carry the session's format so volume uses `CALI_CONDITIONING_SET_WEIGHT` (cali-logic 7.1).

---

## 10. Summary (calisthenics session)

Extends the existing summary:
- Tiles: time, exercises, working sets, **total hold time** (when any holds), and "Volume" only if some sets carried added weight (kg × reps; bodyweight volume is not shown for calisthenics).
- **Ladder progress** list: per ladder trained, "Pull-up ladder: 40% → 60%" or "New step: pull-ups" (record, cali-logic 8).
- **Records** (cali-logic 8) as badges.
- **Next time** per exercise: the next prescription line ("Next: 3 × 8–12, aim 11, 10, 9").
- Pain findings; felt summary (existing).
- Plan line: "Next up: Full body B".
- Edit a set (existing `SetEditSheet` gains the Form broke down toggle, band and added kg fields when relevant).

---

## 11. History

- Calisthenics sessions show their focus disc and label ("Full body A", "Pull", "Level test", "GTG practice").
- Filter chips at the top: **All** · **Gym** · **Calisthenics** (only when both kinds exist).
- Test sessions open the test results screen (13.4). GTG sessions show "GTG: 6 sets of pull-ups".

---

## 12. Ladders and the skill tree

### 12.1 Skill tree `/cali/skills`

- Five sections: **Push**, **Pull**, **Legs**, **Core**, **Skills** (by ladder `area`).
- Each ladder is a vertical **lane** of step nodes from easiest (bottom) to hardest (top) — like climbing. Node states:
  - **Done** (graduated): filled, with a check.
  - **Current** (working step): outlined thick in the area colour, with the progress ring.
  - **Next**: outlined.
  - **Locked**: grey with a lock icon when the kit lacks equipment or prerequisites aren't met; tapping shows why.
  - **Not started**: plain.
- Lanes scroll horizontally within a section on narrow screens. A **List view** toggle shows the same information as a plain list for accessibility (and for 360 px phones).
- Advanced ladders are collapsed behind "Advanced skills (5)" unless the setting is on (cali-logic 12.6).
- Tap a ladder title → ladder detail. Tap a node → exercise info sheet.

### 12.2 Ladder detail `/cali/ladder/:id`

- Header: ladder name, area, goal line (`ladder.goal`), level score as "Step 5 of 9 · 60%".
- **Chart:** level score over time (one point per session trained), with dots where a step was graduated and labels on the first session of each new step. Range chips 12w / 6m / 1y / All. Empty state: "Log this ladder twice to see your line."
- **Steps list:** every step with stage, exercise name, range ("5–8 reps"), standard ("3 × 8 in 2 sessions"), status (Done on date / Current with progress / Next / Locked with reason), alts as chips. The current step shows its last 3 sessions' values.
- **Prerequisites** panel if any, each with met/unmet and how to meet it.
- **Note** (`ladder.note`), and safety notes for advanced ladders.
- **Set my step** button: choose a step from the list; confirm sheet "Start from archer push-ups? Your targets will start at the bottom of its range." Stored per cali-logic 4.7.
- **Your edits:** custom exercises inserted into this ladder, with Remove.

### 12.3 Ladder chips and badges elsewhere

- Picker rows, session cards, logger header and info sheet all show "Step N of M" (cali-spec 6.2, 7.3, 8.1, 6.4).
- Exercise detail (Progress) shows the ladder chart above the exercise's own chart when the exercise is on a ladder.

---

## 13. Level tests

### 13.1 Starting a test

From onboarding, the Home retest card, Progress → Tests, or the plan screen. The intro screen lists the tests that apply (cali-logic 9.2: required ones, plus optional ones for the person's kit and goal), each with a tick (optional ones can be unticked), and "About 15–20 minutes". **Start test** creates a session `day: 'cali'`, `caliFocus: 'test'`.

### 13.2 Test flow

1. Warm-up card (general + relevant blocks), with **Done** or **Skip warm-up** (the latter asks "Sure? A warm-up makes your result more accurate and safer.").
2. One screen per test, in the cali-logic 9.3 order:
   - Title and the equipment/movement pictures.
   - **How to do it**: the protocol steps from the seed.
   - **What counts**: the last protocol line in bold.
   - For max reps: a big counter with **+1** (whole screen tap target below the counter) and **−1**, then **Save**; or type the number.
   - For holds: the hold timer (8.3) in count-up mode; **Stop** saves.
   - For highest-step tests: the ladder's steps as a list from easiest; the person taps the hardest one they completed cleanly ("Box pistol squats: 5 each side ✓"). Help line: "Try the next one after 2 minutes' rest if you think you can."
   - **Skip this test**.
3. Rest screen between tests: a 3-minute countdown (`CALI_TEST_REST_S`), **Skip rest**.
4. Results (13.4).

### 13.3 Storage

Each test is an entry with `testId` and a single working set (reps or seconds; for highest-step tests the entry's `exerciseId` is the reached step and the set holds the reps done). The session finishes normally, so tests appear in History and count for the heat map.

### 13.4 Results screen `/cali/test/:sessionId`

- **Strength profile**: a five-axis radar (push, pull, legs, core, skills) with today's levels, the previous test as a faint outline, and level names ("Solid", from `levelNames`). Each axis value also as text for accessibility ("Pull: 3, Solid").
- **Per test**: result, level, change since the last test ("Push-ups 12 → 17, level 2 → 3").
- **Your starting steps**: per ladder, the placed step (cali-logic 9.5) and whether it differs from the current working step ("Pull-up ladder: you're on negatives; the test suggests pull-ups. **Move up**"). **Move up** sets the step (4.7). Moving down is never applied automatically.
- Training level and what it changes ("Your plan will use 3 sets per exercise").
- Buttons: **Update my plan** (if a plan exists: regenerates set counts and slot choices, keeps custom edits) and **Done**.

### 13.5 Tests on Progress

Progress → **Tests** tab: the latest radar, a line per test over time, and the list of test sessions.

---

## 14. Plans

### 14.1 What a plan is

A plan = a template (seed `templates`) + the person's goal, days, minutes, preferred days and training level, resolved against their ladders and kit every time a session starts (cali-logic 10.2). Only **one plan is active** at a time. Old plans are archived, never deleted unless the person asks.

### 14.2 Plan wizard `/cali/plan/new`

The same steps as onboarding 3–7 (kit check, goal, days and minutes, level source, result), plus:

- **Choose a plan myself**: a list of templates with their blurb, days and suitable levels; picking one skips the goal step (goal = `general_strength`, or keep the current goal).
- **Extras** (step before the result, optional):
  - "Add short skill practice on rest days" (adds the `skill_addon` template as a secondary rotation, cali-spec 14.6) — offered when the goal has a skill ladder.
  - "Grease the groove on {gtgExercise}" — offered when the goal has `gtgExercise`.
- A plan created while another is active asks: "Replace your current plan? It will be archived; your history stays."

### 14.3 Plan screen `/cali/plan`

- **Header:** plan name ("Full body, 3 days"), goal, "Block 2 · Week 3 of 4", **Edit**, **⋯** (Start a new block, Archive, Make a new plan).
- **Next up** card (same as Home 4.2).
- **This week:** seven day columns (Mon–Sun) with the preferred days marked, finished plan sessions as filled discs, today highlighted. Text: "2 of 3 sessions done".
- **Sessions:** each template session (A, B …) as a card listing its slots with the resolved exercise, step and sets × range ("A1 Pull-ups · step 5 · 3 × 3–10"), pair letters, optional slots in muted text, estimated minutes. Slots dropped for equipment show the reason.
- **Block:** a 4-segment bar for the weeks; week 4 labelled "Deload + retest".
- **GTG** and **Skill practice** rows if enabled.
- Empty: "No plan yet. Make one in about a minute." → wizard.

### 14.4 Plan editor `/cali/plan/:id/edit`

For people who want control. Editing a plan copies the template's sessions into `plan.customSessions` (once) and edits those.

- Reorder sessions (drag handle) and rename them.
- In a session: add slot (choose a ladder, a fixed exercise from the picker, or "one step below a ladder"), remove slot, reorder, change sets per level (one stepper — the editor sets the same number for all levels unless "Different per level" is opened), rest, pair letter (A–E or none), optional toggle.
- Change the rotation (chips of session keys in order).
- Change days per week, minutes, preferred days.
- **Reset to template** (confirm).
- Live estimate of minutes per session; a warning when a session runs over the chosen length.
- All edits save immediately; **Undo** for the last change (in memory).

### 14.5 Plans list `/cali/plans`

Active plan first, then archived ones with dates and the number of sessions done. **Make active** on an archived plan (asks to archive the current one). **Delete** (confirm, plan only; sessions stay in history).

### 14.6 Skill practice and GTG add-ons

- **Skill practice:** a second, small rotation (`skill_addon`) shown as a secondary "Skill practice · 10 min" card on Home on days without a main plan session, and as **Other session → Skill practice**. Doesn't advance the main rotation.
- **GTG:** see 15.

### 14.7 Starting a plan session

**Start** creates a session `day: 'cali'`, `caliFocus` = the template session's focus, `planId`, `planSessionKey`, `blockNumber`, `blockWeek`, `format` (from the template session or `pairs` when pairs exist, else `straight`). It resolves every slot (cali-logic 10.2), applies trimming for the time budget (10.4), creates entries in slot order with `slotKey`, `group` (pair letter), `ladderId` and a **prescription snapshot** (cali-spec 18.3), and opens the session screen. If a resolved exercise differs from last time because of a step change, the card shows "New step".

### 14.8 Changing plan when the goal changes

Settings → Calisthenics → Goal, or the plan ⋯ menu. Changing the goal offers to regenerate the plan (keeping custom edits only if the template stays the same).

---

## 15. Greasing the groove

### 15.1 Setup `/cali/gtg`

- Choose an exercise (only `gtgOk` exercises; the goal's `gtgExercise` first).
- Set size: suggested from the best recent clean set × 0.5 (cali-logic 10.9), editable.
- Daily sets target: 3–10 (default 5).
- Text: "Do one easy set every hour or so. Stop well before you struggle. The app can't remind you while it's closed, so pick moments you'll remember: after each bathroom break, every time you pass the bar."
- **Turn off GTG**.

### 15.2 Home card

"GTG · Pull-ups: 2 of 5 sets today (3 each)" with a big **Log a set** button. One tap logs a set of the planned size into today's GTG session (created on the first tap, `caliFocus: 'gtg'`, finished automatically at local midnight or when the app next opens on a later day). A long-press opens a sheet to change the reps of that one set.

### 15.3 Warnings

As cali-logic 10.9: a gentle line under the card if the last two sets were under an hour apart, or if a set was marked "Form broke down".

---

## 16. Progress in calisthenics

### 16.1 Progress tabs

The existing tabs gain a **mode chip row** (All · Gym · Calisthenics) where it matters, and two new tabs appear once calisthenics has been used:

| Tab | Calisthenics content |
| --- | --- |
| Exercises | Calisthenics exercises appear with the chip filter; their sparkline is best reps or best hold per session (and added load when used); the trend badge uses the same `trend()` on those values. |
| **Ladders** (new) | One card per ladder trained: level score line (sparkline), "Step 5 of 9 · 60%", last moved up date. Link to the skill tree. |
| **Tests** (new) | 13.5. |
| Muscles | Unchanged; counts both modes. |
| Balance | Sessions per week stacked by Push/Pull/Legs/Other (gym) and Calisthenics (one colour per focus). |
| Body weight | Unchanged. Relative strength cards can include "Pull-ups: +10 kg × 5" style best sets for calisthenics. |
| Feed | New events (16.3). |

### 16.2 Exercise detail for calisthenics

`/progress/exercise/:id` for a calisthenics exercise:
- The **ladder chart** first (if on a ladder).
- **Main chart:** x = date, y = best reps or best hold per session (clean sets only); a second series for added load when used; GTG practice as small grey dots; deload shading.
- **Records:** rep best, hold best, added-load best, with dates (cali-logic 8).
- **Recent sessions:** "Tue 4 Nov · 10, 9, 8 (1 form broke)".
- How it feels, pain history, notes (existing).

### 16.3 Feed events (calisthenics)

Added to `buildFeed`:
- **New step**: "New step: pull-ups (pull-up ladder)".
- **Step down**: "Moved back to negative pull-ups".
- **Started a ladder**: first session on a ladder.
- **Test done**: "Level test: push 3, pull 2, legs 3, core 2".
- **Plan**: started, block finished, plan changed.
- **Advanced ladder unlocked** (prerequisites met) and **override** used ("You chose to show the planche ladder before its foundations").

### 16.4 Records wall, weekly report, monthly recap

- **PR wall:** calisthenics cards show the newest step reached per ladder, rep best, hold best, added-load best; filter chips All · Gym · Calisthenics.
- **Weekly report:** sessions by kind include calisthenics focus; a "Ladders this week" section (steps gained, ladders trained, ready to move up); C-rule findings beside W-rule findings.
- **Monthly recap:** adds "Steps gained", "Longest hold", "Best test change" and calisthenics sessions to the workout count.

---

## 17. Settings additions

### 17.1 Training mode

Row "Training mode: Gym / Calisthenics / Both" (segmented control). Changing it shows what changes ("Home will show calisthenics"). No data changes.

### 17.2 My equipment `/settings/kit`

- The 14 kit items with their drawing, label and hint, grouped "At home" (floor, wall, raised surface, bands, parallettes, ab wheel, sliders, added weight, foot anchor) and "Bars and rings" (pull-up bar, dip bars, low bar, rings, vertical pole). Toggle each.
- **Bands** (when bands are ticked): a list of bands with a name ("Red", "Blue") and an order from **most help** to **least help** (drag to reorder), **Add band**, delete.
- **Added weight** (when ticked): "Weights you can add" chips in kg (e.g. 5, 10, 15, 20), used for added-load steps when there's no gym profile.
- Copy at the bottom: "The app only suggests exercises you can do with what's ticked here."

### 17.3 Calisthenics settings `/settings/calisthenics`

- **Goal** (opens the goal list; offers to update the plan).
- **Show advanced skills** (off).
- **Hold timer:** Count up / Count down; Count-in seconds (0, 3, 5); **Sounds** on/off; **Vibration** on/off.
- **Rest between pairs:** half the rest (default) / full rest.
- **Greasing the groove** → `/cali/gtg`.
- **Retest reminder:** every block (default) / every 6 weeks / off.
- **Glossary** → `/help/glossary`.
- **Safety note** (read the text again).

### 17.4 Coach (owner-only)

The existing Coach settings stay. For a person who has never entered a passcode, the Coach row reads: "AI review — private to the app owner. If you were given a passcode, enter it here." No other change for others. (The Coach learns about calisthenics in C9.)

### 17.5 About and privacy

Settings → About gains:
- "Your data stays on this phone. There's no account. Backups are files you save and keep."
- "The app works offline. The only things that use the internet are the How to do it links and, if you have a passcode, the AI review."
- The safety note (3.3).
- Licences (existing) and the drawing/data credits.

---

## 18. Data model

### 18.1 Types (add to `src/types/index.ts`)

```ts
export type TrainingMode = 'gym' | 'cali' | 'both';
export type Discipline = 'gym' | 'cali' | 'both';
export type SessionDay = Day | 'other' | 'cali';                // 'cali' is new
export type CaliFocus =
  | 'full' | 'upper' | 'lower' | 'push' | 'pull' | 'legs' | 'core' | 'skill'
  | 'conditioning' | 'test' | 'gtg' | 'custom';
export type CaliFamily =
  | 'push_horizontal' | 'push_vertical' | 'dip'
  | 'pull_vertical' | 'pull_horizontal' | 'muscle_up'
  | 'squat' | 'hinge' | 'hamstring' | 'calf'
  | 'core_anti_extension' | 'core_flexion' | 'core_lateral' | 'core_compression'
  | 'skill_handstand' | 'skill_planche' | 'skill_front_lever' | 'skill_back_lever' | 'skill_flag'
  | 'conditioning' | 'mobility';
export type CaliArea = 'push' | 'pull' | 'legs' | 'core' | 'skill';
export type KitItemId =
  | 'floor' | 'wall' | 'raised_surface' | 'pullup_bar' | 'dip_bars' | 'low_bar' | 'rings'
  | 'parallettes' | 'bands' | 'added_weight' | 'ab_wheel' | 'foot_anchor' | 'slider' | 'vertical_pole';
export type SessionFormat = 'straight' | 'pairs' | 'circuit' | 'emom' | 'amrap' | 'tabata';
export type TrainingLevel = 'beginner' | 'intermediate' | 'advanced';

export interface KitState {
  items: KitItemId[];                       // 'floor' is always treated as present
  bands: { id: string; label: string }[];   // ordered from most help to least help
  addedWeightsKg: number[];
}
export interface TestResult {
  testId: string;
  date: IsoDate;
  sessionId: string;
  value: number;                            // reps or seconds; for highest_step tests, the reps done on the reached step
  stepExerciseId?: string;                  // highest_step tests only
}

export interface CaliMeta {
  family: CaliFamily;
  difficulty: number;
  needs: KitItemId[][];
  wristLoad: 'low' | 'medium' | 'high';
  addLoadOk: boolean;
  gtgOk: boolean;
  skill: boolean;
  tempo?: string;
  coaching: string[];
  mistakes: string[];
}

export interface Exercise {
  // …existing fields…
  discipline?: Discipline;   // absent = 'gym'
  cali?: CaliMeta;
}

export interface LadderStep {
  exerciseId: string;
  stage: 'foundation' | 'beginner' | 'intermediate' | 'advanced' | 'elite';
  range: { min: number; max: number; unit: 'reps' | 's' };
  standard: { sets: number; value: number; sessions: number; perSide?: boolean };
  alts?: string[];
  note?: string;
}
export interface Prerequisite {
  label: string;
  fromStep?: string;
  anyOf: ({ test: string; min: number } | { step: string })[];
}
export type PlacementRule =
  | { test: string; min: number; step: string }
  | { test: string; max: number; step: string }
  | { test: string; step: '@result' }
  | { test: string; stepAtLeast: string; step: string }
  | { test: string; step: string };   // highest_step test taken at all
export interface Ladder {
  id: string; name: string; area: CaliArea; family: CaliFamily;
  kind: 'strength' | 'skill'; goal: string; advanced: boolean;
  afterTop: 'add_load' | 'more_reps' | 'more_time' | 'none';
  prerequisites: Prerequisite[]; placement: PlacementRule[];
  note?: string; steps: LadderStep[];
}
export interface LevelTest {
  id: string; name: string; area: CaliArea; exerciseId: string | null;
  kind: 'max_reps' | 'max_hold' | 'highest_step'; unit: 'reps' | 's' | 'step';
  needs: KitItemId[][]; optional: boolean; showIf?: string;
  protocol: string[]; levels?: number[]; ladderId?: string; stepLevels?: Record<string, number>;
}
export interface Goal {
  id: string; label: string; blurb: string; skillLadder: string | null;
  emphasis: string[]; gtgExercise?: string; rangeBias: 'low' | 'mid' | 'high';
  templates: Record<'2' | '3' | '4' | '5' | '6', string>;
}
export interface TemplateSlot { /* exactly cali-logic 10.2 */ }
export interface TemplateSession {
  key: string; name: string; focus: CaliFocus; slots: TemplateSlot[];
  format?: { type: SessionFormat; rounds?: Record<TrainingLevel, number>; minutes?: Record<TrainingLevel, number>; restBetweenRoundsS?: number };
}
export interface PlanTemplate {
  id: string; name: string; blurb: string; days: number[]; levels: TrainingLevel[];
  rotation: string[]; sessions: TemplateSession[]; extends?: string; addon?: boolean;
  forMode?: 'both'; requiresNo?: KitItemId[];
}
export interface CaliSeed {
  caliSeedVersion: number; newPatterns: string[]; newApparatus: unknown[];
  kit: { id: KitItemId; label: string; hint: string; apparatus: string; always: boolean; defaultOn?: boolean }[];
  levelNames: string[]; exercises: Exercise[]; overlays: { id: string; discipline: Discipline; cali: CaliMeta }[];
  ladders: Ladder[]; tests: LevelTest[]; goals: Goal[]; templates: PlanTemplate[];
  warmups: unknown[]; cooldown: unknown[]; glossary: { term: string; plain: string }[];
}
```

### 18.2 Sessions, entries, sets

```ts
export interface Session {
  // …existing…
  day: SessionDay;                       // 'cali' for calisthenics sessions
  caliFocus?: CaliFocus;
  format?: SessionFormat;                // absent = 'straight'
  planId?: string;
  planSessionKey?: string;               // 'A', 'UB', …
  blockNumber?: number;
  blockWeek?: number;                    // 1–4
  warmupDone?: string[];                 // exercise ids ticked in the warm-up card
  cooldownDone?: string[];
  amrapRounds?: number;
  amrapExtraReps?: number;
}

export interface Entry {
  // …existing…
  slotKey?: string;                      // 'A1'
  group?: string;                        // pair letter 'A'
  ladderId?: string;
  testId?: string;
  prescription?: PrescriptionSnapshot;   // 18.3
  transitionOf?: string;                 // id of the main entry when this is the "finish with" part
}

export interface SetRow {
  // …existing…
  formBroke?: boolean;
  band?: string;                         // band id from cali.kit.bands
  gtg?: boolean;
}
```

None of these fields is indexed, so they need no Dexie version.

### 18.3 Prescription snapshot

When a plan or free session creates or updates an entry, store a compact snapshot of the prescription (cali-logic 5) so History shows what was asked and later rule changes don't rewrite the past:

```ts
export interface PrescriptionSnapshot {
  ruleId: string;
  sets: number;
  unit: 'reps' | 's';
  range: { min: number; max: number };
  targets: number[];
  addedKg?: number;
  band?: string;
  tempo?: string;
  restS: number;
  why: string[];
}
```

The logger reads the **live** prescription (recomputed) while the session is open; the snapshot is refreshed when the session starts and frozen when it finishes.

### 18.4 New table and kv keys

**One new Dexie version** (`this.version(N + 1)`, where N is the current highest version in `db.ts`):

```ts
plans: 'id, status, createdAt'
```

No upgrade function is needed for existing rows (new table only); still write the migration test (open a populated version-N database, upgrade, check every table's counts and a sample of rows).

```ts
export interface Plan {
  id: string;
  name: string;
  goalId: string;
  templateId: string;
  daysPerWeek: number;
  minutes: number;
  preferredDays: number[];          // 1 = Monday … 7 = Sunday
  status: 'active' | 'archived';
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
  blockNumber: number;              // starts at 1
  blockStartedOn: IsoDate;          // a Monday
  customSessions?: TemplateSession[];
  customRotation?: string[];
  skillPractice: boolean;           // add the skill_addon rotation
  archivedAt?: IsoDateTime;
}
```

`kv` keys (no migration needed):

| Key | Value |
| --- | --- |
| `caliSeedVersion` | number, like `seedVersion` |
| `cali.kit` | `{ items: KitItemId[]; bands: { id: string; label: string }[]; addedWeightsKg: number[] }` |
| `cali.goal` | goal id |
| `cali.stepOverrides` | `{ [ladderId]: { exerciseId: string; setAt: IsoDateTime } }` |
| `cali.prereqOverrides` | `{ [ladderId]: IsoDateTime }` |
| `cali.ladderEdits` | `{ [ladderId]: { insert: { exerciseId: string; afterStep: string; range; standard }[]; hide: string[] } }` |
| `cali.gtg` | `{ exerciseId: string; setSize: number; dailySets: number; on: boolean } \| null` |
| `cali.safetyAcknowledgedAt` | IsoDateTime |
| `cali.whatsNewDismissed` | boolean |
| `settings` | gains `trainingMode`, `homeMode`, `cali: { showAdvanced, holdCount: 'up' \| 'down', countInS, sounds, vibration, pairRest: 'half' \| 'full', retest: 'block' \| '6w' \| 'off' }` |

### 18.5 Seed loading

- The calisthenics seed is a second file, `src/data/seed/calisthenics.json` (copy of `docs/calisthenics/calisthenics.seed.json`), with its own `caliSeedVersion`.
- `ensureSeed` (or a new `ensureCaliSeed` called right after it) inserts the new exercises, applies `overlays` to existing gym exercises (`discipline` and `cali`), and keeps `hidden` and `repRangeOverride` exactly as `ensureSeed` does. It runs again whenever either seed version changes. Custom exercises are never touched.
- Ladders, tests, goals, templates, warm-ups, kit and glossary are **read from the seed module at runtime** (not stored in IndexedDB), like `MUSCLES`. Only user data (plans, overrides, edits) is stored.
- The 7 `newApparatus` entries are added to `src/data/apparatus.ts` with drawings (C8); until then they fall back to the closest existing drawing (wall → `floor_mat`, low bar → `squat_rack`, rings → `pullup_bar`, parallettes → `floor_mat`, weight vest → `plates`, slider → `floor_mat`, vertical pole → `pullup_bar`). Keep the fallback map in one place.

### 18.6 Backup

The backup gains `tables.plans` and nothing else (kv keys travel inside `tables.kv` already). `backupVersion` stays **1**: older files simply have no `plans`, and import treats a missing table as empty. Add round-trip tests: export → wipe → import → identical plans, kv calisthenics keys, sessions with calisthenics fields, sets with `formBroke`, `band`, `gtg`.

### 18.7 CSV export

`sets.csv` gains columns (appended at the end, so old spreadsheets still line up): `mode` (gym/cali), `focus`, `ladder`, `added_kg`, `band`, `form_broke`, `gtg`, `format`.

---

## 19. Visual identity additions

- **New day tokens** in both themes, defined like the existing ones (`--day`, `--on-day` via `data-day`):
  - `full` — a green (`--full`, `--on-full`), for full-body, upper/lower and conditioning sessions;
  - `skill` — a violet (`--skill`, `--on-skill`), for skill sessions, skill ladders and tests.
  Check text contrast on each in both themes (4.5:1 for text, 3:1 for large numbers).
- `data-day="cali"` alone is never used; calisthenics screens set `data-day` from the focus: full/upper/lower/conditioning → `full`; push → `push`; pull → `pull`; legs → `legs`; core → `core`; skill/test/gtg → `skill`; custom → `full`.
- **Plate discs** for calisthenics focus use the same `DayDisc` component with the new tokens and labels (Full, Push, Pull, Legs, Core, Skills, Test).
- **Ladder nodes and progress bars** use the area colour of their ladder (push red, pull blue, legs yellow, core grey, skill violet) via `data-day`.
- **Skill tree** is the one new place to be visually bold (like the recap): a climbing-wall feel — lanes of round holds — but still flat surfaces, tokens and hairlines. No gradients, no 3D.
- **Interval timer** uses the largest `num` type in the app, on `bg` with `--day` accents; high contrast in both themes.
- No hex values in components or SVGs; new drawings use the existing drawing classes (`.f .t .pad .wt .bnd .gnd`).

---

## 20. Copy

### 20.1 Tone

As MASTER-PROMPT 6.3: "you", short sentences, name the exercise and the numbers, no exclamation marks, no emoji, safety copy ends with the physio/doctor line. Calisthenics-specific: say **step**, not "progression" or "level", in the UI; say **move up** / **step down**; say **hold** for timed exercises; say **clean** reps.

### 20.2 Key strings (use as written unless a better one is clearer)

| Where | Text |
| --- | --- |
| Mode switch | Gym · Calisthenics |
| Make a plan card | Get a plan made for your goal, days and equipment. |
| Next up | Next up · Full body A · Week 2 of 4 |
| Step badge | Step 5 of 9 |
| Ready badge | Ready to move up |
| Target card | Target: 3 × 8–12. Last time 10, 9, 8. Aim for 10, 9, 9. |
| Transition | Today: 2 sets of diamond push-ups, then 1 set of push-ups. |
| Deload | Deload week: 2 sets, stop well before your limit. |
| Too easy sheet | Switch to archer push-ups for today? |
| No harder step | No harder step with your equipment. Add weight instead? |
| Form toggle | Form broke down |
| Form helper | This set won't count towards moving up. |
| Hold timer | Target 20 s · Start · Stop · Log |
| New step badge | New step: pull-ups |
| Step down | Moved back to negative pull-ups for now. |
| Locked node | Needs rings · Needs: 10 strict pull-ups |
| Prereq override | I understand, show it anyway |
| Test intro | About 15–20 minutes. Rest between tests is built in. |
| Test what counts | A rep counts when … (from the seed) |
| Levels caveat | Levels are a guide for choosing your starting steps, not a score to compare with others. |
| GTG card | GTG · Pull-ups: 2 of 5 sets today (3 each) |
| GTG no reminders | The app can't remind you while it's closed, so pick moments you'll remember. |
| Kit footer | The app only suggests exercises you can do with what's ticked here. |
| Empty ladder chart | Log this ladder twice to see your line. |
| No pull-up bar plan note | Without a bar or rings, pulling is limited to back raises and rows with a backpack. A doorway pull-up bar is the single best addition. |
| Coach for others | AI review — private to the app owner. If you were given a passcode, enter it here. |

### 20.3 Glossary

`/help/glossary`: the seed glossary (39 terms) in alphabetical order with a search box. Words in the UI that appear in the glossary (RIR, EMOM, AMRAP, Tabata, negative, tuck, straddle, false grip, GTG, deload) get a small "?" button that opens that entry in a sheet.

---

## 21. Accessibility and performance

- Every new control is a real button or input with an accessible name. The skill tree has a list view; the radar has a text table; the interval timer announces phase changes with an `aria-live` region.
- The hold timer and interval timer work without sound (visual ring and vibration) and with reduced motion (no ring animation, numbers only).
- Large tap targets: the +1 counter in tests is at least 120 px tall; Log set and Log a GTG set are full-width.
- Performance with the 750-session fixture extended to include 250 calisthenics sessions: calisthenics Home, picker, ladder detail, skill tree and plan screen each render in under 500 ms on the dev machine; `prescribe`, `ladderStatus` for all 19 ladders and `resolveSlot` for a whole plan complete in under 50 ms in Node.

---

## 22. Acceptance checks

Numbered so milestones can cite them.

**Modes and data (C0, C1)**
- CA-1: An existing install with gym data upgrades with no data change; Home looks exactly as before; the What's new card appears once.
- CA-2: A calisthenics session never appears in the gym Home's "Last done", "Your usual", "Suggested next", "Same as last time" or the Other row.
- CA-3: Both kinds of sessions count in weekly sets per muscle and the heat map; a GTG set counts 0 and a circuit set 0.5.
- CA-4: Export → delete everything → import restores plans, calisthenics kv keys and every calisthenics field on sessions, entries and sets; the upgrade from the previous Dexie version keeps every row.
- CA-5: The seed loads 126 new exercises and tags 30 existing ones `both` without changing their ids, `hidden` or rep range overrides.

**Picker, logging, swap (C1)**
- CA-6: With only floor and wall in the kit, the picker (kit filter on) shows no exercise that needs a bar, rings, dip bars or bands; search still finds them, greyed with the reason.
- CA-7: Logging three prescribed sets takes three taps on Log set.
- CA-8: The hold timer counts in 3 seconds, saves the seconds to the draft on Stop, and logs on Log.
- CA-9: Too hard on diamond push-ups with no sets logged replaces the entry with push-ups; with sets logged it adds push-ups after it.
- CA-10: The calisthenics swap for pull-ups with the kit {pull-up bar, rings} returns chin-ups / neutral-grip / … from the same family within ±1 difficulty, never a gym machine.

**Ladders and prescriptions (C2)**
- CA-11: The worked examples in cali-logic 14.1–14.5 pass as tests and match what the logger shows.
- CA-12: A unilateral step graduates only when both sides meet the standard.
- CA-13: Band-assisted pull-ups never graduate the pull-up step.
- CA-14: The ladder chart shows one point per session and labels each new step.
- CA-15: Set my step changes the working step and the next prescription starts at the bottom of that step's range.

**Tests and onboarding (C3, C4)**
- CA-16: A fresh install opens the welcome flow; choosing Calisthenics, a kit, a goal and 3 days, then skipping the test, produces a plan whose every exercise is available with that kit.
- CA-17: The test example in cali-logic 14.7 gives the stated placements and profile.
- CA-18: Test results offer Move up but never move a ladder down automatically.

**Plans (C4)**
- CA-19: For every goal × days (2–6) × three kits (floor only; floor + pull-up bar; full kit) × three levels, the generated plan has no empty session, no unavailable exercise, and every session estimate within the chosen minutes + 10%, or a visible "About N min" note.
- CA-20: Next up follows the rotation regardless of calendar gaps.
- CA-21: Week 4 sessions are deloads (sets × 0.6) and C7/C8 appear after week 4.
- CA-22: Editing a plan copies sessions once; Reset to template restores them.

**Formats (C5)**
- CA-23: An EMOM of 10 minutes with 2 exercises produces 10 work phases alternating exercises, each starting on the minute.
- CA-24: AMRAP rounds and extra reps turn into the right sets per exercise.
- CA-25: GTG: one tap logs a set of the planned size into today's GTG session; sets on another day go into a new GTG session.

**Progress (C6)**
- CA-26: The PR wall, summary badges and recap agree on calisthenics records (test on sample data).
- CA-27: The weekly report includes calisthenics sessions and the ladders section.

**Rules and safety (C7)**
- CA-28: Every C rule has a positive and a negative test, and snapshot tests for its message.
- CA-29: A wrist pain mark (severity 2) after pseudo planche push-ups shows C5 with incline push-ups or a parallettes note, and the swap list excludes wrist-loading exercises for 14 days.
- CA-30: With Show advanced skills off, the planche ladder is locked with its prerequisites; the override shows it and adds a feed event.

**Drawings (C8)**
- CA-31: Every calisthenics exercise has an equipment drawing (no fallback left) and a movement pictogram; the 32 skill poses are distinct in a contact sheet in both themes.

**Coach (C9)**
- CA-32: A person without a passcode sees the Coach as private to the owner and the app makes no network request to the function.
- CA-33: The owner's payload includes the calisthenics block and still validates; the reply renders.

**Release (C10)**
- CA-34: Offline, every calisthenics screen works.
- CA-35: Full walkthrough passes in light and dark with no console errors; 360 px screenshots show no truncation of step names or targets.
